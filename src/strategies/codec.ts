import type { Atom, Binop, Frame, Instr, Memory, PcAtom, StackFrame, State, Value } from '../../workload/src/machine.ts'
import { binops } from '../../workload/src/machine.ts'
import type { Variation } from '../../workload/src/indist.ts'
import { type Label, labels } from '../../workload/src/rules.ts'

// Jazzer.js hands its target bytes, so a variation is read from them field by field and written back the same way, a number as one signed byte and a list as its length then its items.
// Every read takes a byte past the end as zero, so any bytes decode to some variation.

const ops = ['Lab', 'MLab', 'PcLab', 'BCall', 'BRet', 'PutLab', 'Noop', 'Put', 'BinOp', 'Jump', 'Bnz', 'Load', 'Store', 'Write', 'Upgrade', 'Alloc', 'PSetOff', 'Halt', 'PGetOff', 'MSize', 'Mov'] as const
const valueKinds = ['int', 'ptr', 'lab'] as const

// The longest list a decoded variation holds, past the longest any seed holds.
const listLimit = 16

type Reader = { int: () => number; pick: <T>(items: readonly T[]) => T; list: <T>(item: () => T) => T[] }

const readerOf = (bytes: Uint8Array): Reader => {
  let offset = 0
  const byte = (): number => bytes[offset++] ?? 0
  const pick = <T>(items: readonly T[]): T => {
    const [first] = items
    if (first === undefined) throw new Error('picked from an empty list')
    return items[byte() % items.length] ?? first
  }
  return {
    int: (): number => (byte() << 24) >> 24,
    pick,
    list: <T>(item: () => T): T[] => Array.from({ length: byte() % (listLimit + 1) }, item),
  }
}

const valueOf = (read: Reader): Value => {
  const kind = read.pick(valueKinds)
  if (kind === 'int') return { kind, n: read.int() }
  if (kind === 'lab') return { kind, label: read.pick(labels) }
  return { kind, ptr: { block: { index: read.int(), stamp: read.pick(labels) }, offset: read.int() } }
}

const atomOf = (read: Reader): Atom => ({ value: valueOf(read), label: read.pick(labels) })
const pcOf = (read: Reader): PcAtom => ({ addr: read.int(), label: read.pick(labels) })

const instrOf = (read: Reader): Instr => {
  const op = read.pick(ops)
  if (op === 'BRet' || op === 'Noop' || op === 'Halt') return { op }
  if (op === 'PcLab' || op === 'Jump') return { op, r1: read.int() }
  if (op === 'PutLab') return { op, label: read.pick(labels), r1: read.int() }
  if (op === 'Put' || op === 'Bnz') return { op, n: read.int(), r1: read.int() }
  if (op === 'BinOp') return { op, binop: read.pick(binops), r1: read.int(), r2: read.int(), r3: read.int() }
  if (op === 'BCall' || op === 'Alloc' || op === 'PSetOff') return { op, r1: read.int(), r2: read.int(), r3: read.int() }
  return { op, r1: read.int(), r2: read.int() }
}

const stateOf = (read: Reader): State => {
  const imem = read.list(() => instrOf(read))
  const mem = Object.fromEntries(labels.map((stamp) => [stamp, read.list((): Frame => ({ stamp, label: read.pick(labels), atoms: read.list(() => atomOf(read)) }))]))
  const stack = read.list((): StackFrame => ({ pc: pcOf(read), label: read.pick(labels), regs: read.list(() => atomOf(read)), ret: read.int() }))
  const regs = read.list(() => atomOf(read))
  return { imem, mem: { L: mem.L ?? [], M1: mem.M1 ?? [], M2: mem.M2 ?? [], H: mem.H ?? [] }, stack, regs, pc: pcOf(read) }
}

export const variationOf = (bytes: Uint8Array): Variation => {
  const read = readerOf(bytes)
  return { obs: read.pick(labels), a: stateOf(read), b: stateOf(read) }
}

// The writer mirrors each read above in the same order.
const indexIn = <T>(items: readonly T[], item: T): number => items.indexOf(item)
const int = (n: number): number => n & 0xff
const label = (each: Label): number => indexIn(labels, each)

const valueBytes = (value: Value): number[] => {
  if (value.kind === 'int') return [0, int(value.n)]
  if (value.kind === 'lab') return [2, label(value.label)]
  return [1, int(value.ptr.block.index), label(value.ptr.block.stamp), int(value.ptr.offset)]
}

const atomBytes = ({ value, label: each }: Atom): number[] => [...valueBytes(value), label(each)]
const pcBytes = ({ addr, label: each }: PcAtom): number[] => [int(addr), label(each)]
const listBytes = <T>(items: T[], bytesOf: (item: T) => number[]): number[] => [items.length, ...items.flatMap(bytesOf)]

const instrBytes = (instr: Instr): number[] => {
  const head = indexIn(ops, instr.op)
  if (instr.op === 'BRet' || instr.op === 'Noop' || instr.op === 'Halt') return [head]
  if (instr.op === 'PcLab' || instr.op === 'Jump') return [head, int(instr.r1)]
  if (instr.op === 'PutLab') return [head, label(instr.label), int(instr.r1)]
  if (instr.op === 'Put' || instr.op === 'Bnz') return [head, int(instr.n), int(instr.r1)]
  if (instr.op === 'BinOp') return [head, indexIn<Binop>(binops, instr.binop), int(instr.r1), int(instr.r2), int(instr.r3)]
  if (instr.op === 'BCall' || instr.op === 'Alloc' || instr.op === 'PSetOff') return [head, int(instr.r1), int(instr.r2), int(instr.r3)]
  return [head, int(instr.r1), int(instr.r2)]
}

const memoryBytes = (mem: Memory): number[] => labels.flatMap((stamp) => listBytes(mem[stamp], (frame) => [label(frame.label), ...listBytes(frame.atoms, atomBytes)]))

const stateBytes = (s: State): number[] => [
  ...listBytes(s.imem, instrBytes),
  ...memoryBytes(s.mem),
  ...listBytes(s.stack, (frame) => [...pcBytes(frame.pc), label(frame.label), ...listBytes(frame.regs, atomBytes), int(frame.ret)]),
  ...listBytes(s.regs, atomBytes),
  ...pcBytes(s.pc),
]

export const bytesOf = ({ obs, a, b }: Variation): Uint8Array => Uint8Array.from([label(obs), ...stateBytes(a), ...stateBytes(b)])
