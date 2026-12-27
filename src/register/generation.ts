// The authors' hand-written SSNI generator, ported from QuickChick/TestingNoninterference's register/Generation.hs (MIT): GenSSNI's parameters, popInstrSSNI and smartVary.

import type { Random as FastCheckRandom } from 'fast-check'
import { type Atom, type Block, type Instr, type Memory, type PcAtom, type StackFrame, type State, type Value, alloc, binops, blocksBelow, emptyMemory, frameAt } from '../../workload/src/machine.ts'
import type { Variation } from '../../workload/src/indist.ts'
import { type Label, flowsTo, labels, labelsBelow, lub } from '../../workload/src/rules.ts'

export type Random = { int: (min: number, max: number) => number; pick: <T>(items: readonly T[]) => T; frequency: <T>(options: [number, () => T][]) => T }

// QuickCheck's choose takes its range in either order, so a reversed range is read low to high.
export const randomOf = (random: FastCheckRandom): Random => {
  const int = (min: number, max: number): number => random.nextInt(Math.min(min, max), Math.max(min, max))
  const pick = <T>(items: readonly T[]): T => {
    const item = items[int(0, items.length - 1)]
    if (item === undefined) throw new Error('pick needs an item')
    return item
  }
  const frequency = <T>(options: [number, () => T][]): T => {
    const weighted = options.filter(([weight]) => weight > 0)
    const total = weighted.reduce((sum, [weight]) => sum + weight, 0)
    let roll = int(1, total)
    for (const [weight, make] of weighted) {
      roll -= weight
      if (roll <= 0) return make()
    }
    throw new Error('frequency needs a positive weight')
  }
  return { int, pick, frequency }
}

// What generation threads through: the code length, each frame with the length its pointers range over, and the register count.
type Info = { codeLen: number; frames: { block: Block; len: number }[]; regs: number }

const ssniParameters = { minFrames: 2, maxFrames: 2, minFrameSize: 2, maxFrameSize: 2, minCodeSize: 2, maxCodeSize: 42, registers: 10 }

const genLabel = (r: Random): Label => r.pick(labels)
const genPointer = (r: Random, info: Info): Value => {
  const { block, len } = r.pick(info.frames)
  return { kind: 'ptr', ptr: { block, offset: r.int(0, len - 1) } }
}
const genValue = (r: Random, info: Info): Value => {
  const options: [number, () => Value][] = [
    [1, (): Value => ({ kind: 'int', n: r.int(0, info.codeLen - 1) })],
    [1, (): Value => ({ kind: 'lab', label: genLabel(r) })],
  ]
  if (info.frames.length) options.push([1, (): Value => genPointer(r, info)])
  return r.frequency(options)
}
const genAtom = (r: Random, info: Info): Atom => ({ value: genValue(r, info), label: genLabel(r) })
const genPc = (r: Random, info: Info): PcAtom => ({ addr: r.int(0, info.codeLen - 1), label: genLabel(r) })
const genRegs = (r: Random, info: Info): Atom[] => Array.from({ length: info.regs }, () => genAtom(r, info))
const genStackFrame = (r: Random, info: Info): StackFrame => ({ regs: genRegs(r, info), pc: { addr: genPc(r, info).addr, label: genLabel(r) }, ret: r.int(0, info.regs - 1), label: genLabel(r) })
const genStack = (r: Random, info: Info): StackFrame[] =>
  r.frequency([
    [1, (): StackFrame[] => []],
    [9, (): StackFrame[] => [genStackFrame(r, info)]],
  ])

// Generation.hs's ainstr: a structurally valid instruction, weighted, choosing registers by what they hold.
export const ainstr = (r: Random, s: State): Instr => {
  const codeLen = s.imem.length
  const dptr: number[] = []
  const cptr: number[] = []
  const num: number[] = []
  const lab: number[] = []
  for (const [index, atom] of s.regs.entries()) {
    if (atom.value.kind === 'int') {
      num.push(index)
      if (atom.value.n >= 0 && atom.value.n < codeLen) cptr.push(index)
    }
    if (atom.value.kind === 'ptr') dptr.push(index)
    if (atom.value.kind === 'lab') lab.push(index)
  }
  const reg = (): number => r.int(0, s.regs.length - 1)
  const options: [number, () => Instr][] = [
    [5, (): Instr => ({ op: 'Noop' })],
    [10, (): Instr => ({ op: 'PcLab', r1: reg() })],
    [10, (): Instr => ({ op: 'Lab', r1: reg(), r2: reg() })],
    [10, (): Instr => ({ op: 'PutLab', label: genLabel(r), r1: reg() })],
    [10, (): Instr => ({ op: 'Put', n: r.int(-10, 10), r1: reg() })],
    [10, (): Instr => ({ op: 'Mov', r1: reg(), r2: reg() })],
  ]
  if (dptr.length) {
    options.push(
      [10, (): Instr => ({ op: 'MLab', r1: r.pick(dptr), r2: reg() })],
      [13, (): Instr => ({ op: 'Load', r1: r.pick(dptr), r2: reg() })],
      [30, (): Instr => ({ op: 'Store', r1: r.pick(dptr), r2: reg() })],
      [30, (): Instr => ({ op: 'Write', r1: r.pick(dptr), r2: reg() })],
      [10, (): Instr => ({ op: 'MSize', r1: r.pick(dptr), r2: reg() })],
      [10, (): Instr => ({ op: 'PGetOff', r1: r.pick(dptr), r2: reg() })],
    )
  }
  if (lab.length && cptr.length) options.push([10, (): Instr => ({ op: 'BCall', r1: r.pick(cptr), r2: r.pick(lab), r3: reg() })])
  if (s.stack.length) options.push([20, (): Instr => ({ op: 'BRet' })])
  if (num.length && lab.length) options.push([13, (): Instr => ({ op: 'Alloc', r1: r.pick(num), r2: r.pick(lab), r3: reg() })])
  if (dptr.length && lab.length) options.push([30, (): Instr => ({ op: 'Upgrade', r1: r.pick(dptr), r2: r.pick(lab) })])
  if (cptr.length) options.push([10, (): Instr => ({ op: 'Jump', r1: r.pick(cptr) })])
  if (num.length) {
    options.push([10, (): Instr => ({ op: 'Bnz', n: r.int(-1, 2), r1: r.pick(num) })])
    options.push([10, (): Instr => ({ op: 'BinOp', binop: r.pick(binops), r1: r.pick(num), r2: r.pick(num), r3: reg() })])
  }
  if (dptr.length && num.length) options.push([10, (): Instr => ({ op: 'PSetOff', r1: r.pick(dptr), r2: r.pick(num), r3: reg() })])
  return r.frequency(options)
}

// Generation.hs's genInitMem and populateMemory: two frames of two atoms, stamped bottom, with the odd pointer lengths its countdown gives.
const genMemory = (r: Random, info: Omit<Info, 'frames'>): { mem: Memory; frames: Info['frames'] } => {
  let mem = emptyMemory()
  const frames: Info['frames'] = []
  const count = r.int(ssniParameters.minFrames, ssniParameters.maxFrames)
  for (let left = count; left > 0; left--) {
    const size = r.int(ssniParameters.minFrameSize, ssniParameters.maxFrameSize)
    const made = alloc(size, genLabel(r), 'L', { value: { kind: 'int', n: 0 }, label: 'L' }, mem)
    if (!made) throw new Error('a frame of two atoms is always allocated')
    mem = made.mem
    frames.unshift({ block: made.block, len: size - left })
  }
  const full = { ...info, frames }
  for (const block of blocksBelow('H', mem)) {
    const frame = frameAt(mem, block)
    if (frame) mem[block.stamp][block.index] = { ...frame, atoms: frame.atoms.map(() => genAtom(r, full)) }
  }
  return { mem, frames }
}

// The variation of one state: its high parts redrawn so the two stay indistinguishable to the observer.
const varyValue = (r: Random, info: Info, value: Value): Value => {
  if (value.kind === 'int') {
    const n = r.frequency([
      [1, (): number => 0],
      [10, (): number => r.int(0, info.codeLen - 1)],
    ])
    return { kind: 'int', n }
  }
  if (value.kind === 'ptr') return genPointer(r, info)
  return { kind: 'lab', label: genLabel(r) }
}
const varyAtom = (r: Random, info: Info, obs: Label, atom: Atom): Atom => (flowsTo(atom.label, obs) ? atom : { value: varyValue(r, info, atom.value), label: atom.label })
const strictlyAbove = (obs: Label): Label[] => labelsBelow('H').filter((label) => flowsTo(obs, label) && label !== obs)
const varyMemory = (r: Random, info: Info, obs: Label, mem: Memory): Memory => {
  const varied: Memory = { L: mem.L.slice(), M1: mem.M1.slice(), M2: mem.M2.slice(), H: mem.H.slice() }
  for (const block of blocksBelow('H', mem)) {
    const frame = frameAt(mem, block)
    if (!frame) continue
    const fresh = (): Atom[] => Array.from({ length: r.int(frame.atoms.length, frame.atoms.length + 1) }, () => genAtom(r, info))
    if (!flowsTo(frame.stamp, obs)) varied[block.stamp][block.index] = { stamp: frame.stamp, label: genLabel(r), atoms: fresh() }
    else if (!flowsTo(lub(frame.stamp, frame.label), obs)) varied[block.stamp][block.index] = { ...frame, atoms: fresh() }
    else varied[block.stamp][block.index] = { ...frame, atoms: frame.atoms.map((atom) => varyAtom(r, info, obs, atom)) }
  }
  return varied
}
const varyStack = (r: Random, info: Info, obs: Label, stack: StackFrame[]): StackFrame[] =>
  stack.map((frame) =>
    flowsTo(frame.pc.label, obs)
      ? { ...frame, regs: frame.regs.map((atom) => varyAtom(r, info, obs, atom)) }
      : { pc: { addr: genPc(r, info).addr, label: r.pick(strictlyAbove(obs)) }, label: genLabel(r), regs: genRegs(r, info), ret: r.int(0, info.regs - 1) },
  )
export const vary = (r: Random, info: Info, obs: Label, s: State): State => {
  if (flowsTo(s.pc.label, obs)) return { ...s, regs: s.regs.map((atom) => varyAtom(r, info, obs, atom)), mem: varyMemory(r, info, obs, s.mem), stack: varyStack(r, info, obs, s.stack) }
  return { ...s, pc: { addr: genPc(r, info).addr, label: r.pick(strictlyAbove(obs)) }, mem: varyMemory(r, info, obs, s.mem), stack: varyStack(r, info, obs, s.stack), regs: genRegs(r, info) }
}

// Generation.hs's genVariationState under GenSSNI: one structurally valid instruction filling the code, a smart state around it, and its variation.
export const handVariation = (r: Random): Variation => {
  const codeLen = r.int(ssniParameters.minCodeSize, ssniParameters.maxCodeSize)
  const base = { codeLen, regs: ssniParameters.registers }
  const { mem, frames } = genMemory(r, base)
  const info = { ...base, frames }
  const pc = { addr: r.int(0, codeLen - 1), label: genLabel(r) }
  const s0: State = { imem: Array.from({ length: codeLen }, () => ({ op: 'Noop' })), mem, stack: genStack(r, info), regs: genRegs(r, info), pc }
  const instruction = ainstr(r, s0)
  const s: State = { ...s0, imem: Array.from({ length: codeLen }, () => instruction) }
  const obs = r.pick(labels)
  return { obs, a: s, b: vary(r, info, obs, s) }
}
