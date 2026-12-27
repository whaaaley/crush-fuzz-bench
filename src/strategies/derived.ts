import { Random as FastCheckRandom } from 'fast-check'
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus'
import { type Atom, type Instr, type Memory, type State, type Value, binops, emptyMemory, taken } from '../../workload/src/machine.ts'
import { type Random, randomOf } from '../register/generation.ts'
import { type Variation, ssni } from '../../workload/src/indist.ts'
import { type Table, labels } from '../../workload/src/rules.ts'

export type Found = { tests: number; ms: number; input: Variation } | undefined
export type Strategy = (table: Table, seed: number, limitMs: number) => Found

// How many of the inputs a search tried ended in each verdict, for telling how many reach the property.
export const verdictCounts = { passed: 0, discarded: 0, failed: 0 }

export const search = (table: Table, limitMs: number, next: () => Variation, kept?: (variation: Variation) => void): Found => {
  const start = performance.now()
  for (let tests = 1; ; tests++) {
    if (tests % 256 === 0 && performance.now() - start > limitMs) return undefined
    const variation = next()
    taken.length = 0
    const verdict = ssni(table, variation)
    verdictCounts[verdict]++
    if (verdict === 'failed') return { tests, ms: performance.now() - start, input: variation }
    kept?.(variation)
  }
}

// The generators a library derives from the types alone: every constructor alike, small numbers, uniform labels, no regard for which values are pointers or addresses.
const ops = ['Lab', 'MLab', 'PcLab', 'BCall', 'BRet', 'PutLab', 'Noop', 'Put', 'BinOp', 'Jump', 'Bnz', 'Load', 'Store', 'Write', 'Upgrade', 'Alloc', 'PSetOff', 'Halt', 'PGetOff', 'MSize', 'Mov'] as const
const derivedValue = (r: Random): Value =>
  r.frequency<Value>([
    [1, (): Value => ({ kind: 'int', n: r.int(-10, 10) })],
    [1, (): Value => ({ kind: 'lab', label: r.pick(labels) })],
    [1, (): Value => ({ kind: 'ptr', ptr: { block: { index: r.int(0, 2), stamp: r.pick(labels) }, offset: r.int(-1, 3) } })],
  ])
export const derivedAtom = (r: Random): Atom => ({ value: derivedValue(r), label: r.pick(labels) })
export const derivedInstr = (r: Random): Instr => {
  const reg = (): number => r.int(0, 9)
  const op = r.pick(ops)
  if (op === 'BRet' || op === 'Noop' || op === 'Halt') return { op }
  if (op === 'PcLab' || op === 'Jump') return { op, r1: reg() }
  if (op === 'PutLab') return { op, label: r.pick(labels), r1: reg() }
  if (op === 'Put') return { op, n: r.int(-10, 10), r1: reg() }
  if (op === 'Bnz') return { op, n: r.int(-10, 10), r1: reg() }
  if (op === 'BinOp') return { op, binop: r.pick(binops), r1: reg(), r2: reg(), r3: reg() }
  if (op === 'BCall' || op === 'Alloc' || op === 'PSetOff') return { op, r1: reg(), r2: reg(), r3: reg() }
  return { op, r1: reg(), r2: reg() }
}
const derivedMemory = (r: Random): Memory => {
  const mem = emptyMemory()
  for (const stamp of labels) {
    mem[stamp] = Array.from({ length: r.int(0, 1) }, () => ({ stamp, label: r.pick(labels), atoms: Array.from({ length: r.int(0, 3) }, () => derivedAtom(r)) }))
  }
  return mem
}
export const derivedState = (r: Random): State => {
  const imem = Array.from({ length: r.int(1, 10) }, () => derivedInstr(r))
  const regs = Array.from({ length: 10 }, () => derivedAtom(r))
  const stack = Array.from({ length: r.int(0, 1) }, () => ({ pc: { addr: r.int(0, 9), label: r.pick(labels) }, label: r.pick(labels), regs: Array.from({ length: 10 }, () => derivedAtom(r)), ret: r.int(0, 9) }))
  return { imem, mem: derivedMemory(r), stack, regs, pc: { addr: r.int(0, imem.length - 1), label: r.pick(labels) } }
}

export const randomFor = (seed: number): Random => randomOf(new FastCheckRandom(xoroshiro128plus(seed)))
