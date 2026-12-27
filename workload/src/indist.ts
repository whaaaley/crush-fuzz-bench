// Indistinguishability over register machine states and the single-step noninterference property, ported from QuickChick/TestingNoninterference's register/ (MIT), Indist.hs and SSNI.hs.

import { type Atom, type Block, type Frame, type Memory, type PcAtom, type StackFrame, type State, frameAt, present, sameValue, step, take, taken } from './machine.ts'
import { type Label, type Table, flowsTo, labelsBelow } from './rules.ts'

const sameList = <T>(a: T[], b: T[], same: (x: T, y: T) => boolean): boolean => {
  if (!take('list length', a.length === b.length)) return false
  return a.every((x, i) => {
    const y = b[i]
    return y !== undefined && same(x, y)
  })
}

// Two atoms are indistinguishable with equal labels, and equal values when the label is low.
export const indistAtom = (obs: Label) => {
  return (a: Atom, b: Atom): boolean => {
    if (take('atom labels', a.label !== b.label)) return false
    if (take('atom low', flowsTo(a.label, obs))) return sameValue(a.value, b.value)
    return true
  }
}

// Pcs are compared only where either is low, and then must be equal, the pc protecting its own label.
const samePc = (a: PcAtom, b: PcAtom): boolean => a.label === b.label && a.addr === b.addr

// Two frames with a low stamp have equal labels, and indistinguishable atoms when their label is low.
const indistFrame = (obs: Label) => {
  return (a: Frame, b: Frame): boolean => take('frame labels', a.label === b.label) && (!flowsTo(a.label, obs) || sameList(a.atoms, b.atoms, indistAtom(obs)))
}

// Memory compares the frames whose stamps are below the observer, level by level in allocation order.
const indistMemory = (obs: Label, a: Memory, b: Memory): boolean => {
  const framesOf = (mem: Memory): Frame[] => labelsBelow(obs).flatMap((stamp) => mem[stamp])
  return sameList(framesOf(a), framesOf(b), indistFrame(obs))
}

const indistFrameOfStack = (obs: Label) => {
  return (a: StackFrame, b: StackFrame): boolean => {
    if (take('stack frame low', flowsTo(a.pc.label, obs) || flowsTo(b.pc.label, obs))) {
      return samePc(a.pc, b.pc) && a.label === b.label && sameList(a.regs, b.regs, indistAtom(obs)) && a.ret === b.ret
    }
    return true
  }
}

// A high pc's stack is cropped to its first low frame, since the frames above it were pushed in a secret context.
const cropTop = (obs: Label, stack: StackFrame[]): StackFrame[] => {
  const index = stack.findIndex((frame) => flowsTo(frame.pc.label, obs))
  return index < 0 ? [] : stack.slice(index)
}

const indistStack = (obs: Label, a: State, b: State): boolean => {
  const croppedA = flowsTo(a.pc.label, obs) ? a.stack : cropTop(obs, a.stack)
  const croppedB = flowsTo(b.pc.label, obs) ? b.stack : cropTop(obs, b.stack)
  return sameList(croppedA, croppedB, indistFrameOfStack(obs))
}

const sameInstructions = (a: State, b: State): boolean => take('imem', JSON.stringify(a.imem) === JSON.stringify(b.imem))

// Indist.hs's state indistinguishability, ≈full-ws: instructions, memories and stacks always, pcs and registers when either pc is low.
export const indist = (obs: Label, a: State, b: State): boolean => {
  if (!sameInstructions(a, b) || !indistMemory(obs, a.mem, b.mem) || !indistStack(obs, a, b)) return false
  if (take('state pc low', flowsTo(a.pc.label, obs) || flowsTo(b.pc.label, obs))) return samePc(a.pc, b.pc) && sameList(a.regs, b.regs, indistAtom(obs))
  return true
}

// Reachability.hs's well-formedness, the invariant the noninterference proof assumes: for each observer, every frame reachable through its low pointers has a low stamp.
// A state outside it can leak through a low pointer into a frame memory indistinguishability never compares, so the property holds only within it.
const reachableOf = (obs: Label, s: State): Block[] => {
  const roots = [...(flowsTo(s.pc.label, obs) ? s.regs : []), ...s.stack.flatMap((frame) => (flowsTo(frame.pc.label, obs) ? frame.regs : []))]
  const lowBlocks = (atoms: Atom[]): Block[] => atoms.flatMap((atom) => (atom.value.kind === 'ptr' && flowsTo(atom.label, obs) ? [atom.value.ptr.block] : []))
  const seen = new Map<string, Block>()
  const pending = lowBlocks(roots)
  for (let block = pending.pop(); block; block = pending.pop()) {
    const key = `${block.stamp}:${block.index}`
    if (seen.has(key)) continue
    seen.set(key, block)
    const frame = frameAt(s.mem, block)
    if (frame && take('reach frame low', flowsTo(frame.label, obs))) pending.push(...lowBlocks(frame.atoms))
  }
  return [...seen.values()]
}

export const wellFormed = (s: State): boolean => labelsBelow('H').every((obs) => reachableOf(obs, s).every((block) => flowsTo(block.stamp, obs)))

export type Variation = { obs: Label; a: State; b: State }
export type Verdict = 'passed' | 'discarded' | 'failed'

// SSNI.hs's single-step noninterference over one variation: its three unwinding conditions, discarding a pair that is not indistinguishable or whose step fails.
export const ssni = (table: Table, { obs, a, b }: Variation): Verdict => {
  // Each check records only its own decisions, so a search calling it in one process does not grow the list without bound.
  taken.length = 0
  if (take('ssni well formed', !wellFormed(a) || !wellFormed(b))) return 'discarded'
  if (take('ssni indist', !indist(obs, a, b))) return 'discarded'
  const a2 = step(table, a)
  if (!present('ssni first steps', a2)) return 'discarded'
  const isLow = (s: State): boolean => flowsTo(s.pc.label, obs)
  if (take('ssni low start', isLow(a))) {
    const b2 = step(table, b)
    if (!present('ssni second steps', b2)) return 'discarded'
    return indist(obs, a2, b2) ? 'passed' : 'failed'
  }
  if (take('ssni high to low', isLow(a2))) {
    const b2 = step(table, b)
    if (!present('ssni second steps high', b2)) return 'discarded'
    if (take('ssni second low', isLow(b2))) return indist(obs, a2, b2) ? 'passed' : 'failed'
    return indist(obs, b, b2) ? 'passed' : 'failed'
  }
  return indist(obs, a, a2) ? 'passed' : 'failed'
}
