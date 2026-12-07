// The information-flow register machine's state and step, ported from QuickChick/TestingNoninterference's register/ (MIT), Memory.hs, Primitives.hs, Instructions.hs and Machine.hs.

import { type Kind, type Label, type Table, applyRule, flows, labelsBelow, lub } from './rules.ts'

// The fork counters the instrumenter would add: each decision side a run takes, in order, which a search tallies itself so the machine branches the same on every run.
export const taken: string[] = []
export const take = (id: string, value: boolean): boolean => {
  taken.push(`${id}:${value}`)
  return value
}

// A decision on whether a value passes a check, recorded as `take` records one, that narrows the value for the code after it.
export const checks = <T, U extends T>(id: string, value: T, is: (value: T) => value is U): value is U => take(id, is(value))
const isPresent = <T>(value: T | undefined): value is T => value !== undefined
export const present = <T>(id: string, value: T | undefined): value is T => checks(id, value, isPresent)

// A block names a frame by its index among the frames allocated at its stamp.
export type Block = { index: number; stamp: Label }
export type Pointer = { block: Block; offset: number }
export type Value = { kind: 'int'; n: number } | { kind: 'ptr'; ptr: Pointer } | { kind: 'lab'; label: Label }
export type Atom = { value: Value; label: Label }
export type Frame = { stamp: Label; label: Label; atoms: Atom[] }

// Memory holds each level's frames in allocation order, so a block's index is its place in its level's list.
export type Memory = Record<Label, Frame[]>

export const binops = ['add', 'mult', 'flowsTo', 'join', 'eq'] as const
export type Binop = (typeof binops)[number]

export type Instr =
  | { op: 'Lab'; r1: number; r2: number }
  | { op: 'MLab'; r1: number; r2: number }
  | { op: 'PcLab'; r1: number }
  | { op: 'BCall'; r1: number; r2: number; r3: number }
  | { op: 'BRet' }
  | { op: 'PutLab'; label: Label; r1: number }
  | { op: 'Noop' }
  | { op: 'Put'; n: number; r1: number }
  | { op: 'BinOp'; binop: Binop; r1: number; r2: number; r3: number }
  | { op: 'Jump'; r1: number }
  | { op: 'Bnz'; n: number; r1: number }
  | { op: 'Load'; r1: number; r2: number }
  | { op: 'Store'; r1: number; r2: number }
  | { op: 'Write'; r1: number; r2: number }
  | { op: 'Upgrade'; r1: number; r2: number }
  | { op: 'Alloc'; r1: number; r2: number; r3: number }
  | { op: 'PSetOff'; r1: number; r2: number; r3: number }
  | { op: 'Halt' }
  | { op: 'PGetOff'; r1: number; r2: number }
  | { op: 'MSize'; r1: number; r2: number }
  | { op: 'Mov'; r1: number; r2: number }

export type PcAtom = { addr: number; label: Label }
export type StackFrame = { pc: PcAtom; label: Label; regs: Atom[]; ret: number }
export type State = { imem: Instr[]; mem: Memory; stack: StackFrame[]; regs: Atom[]; pc: PcAtom }

export const emptyMemory = (): Memory => ({ L: [], M1: [], M2: [], H: [] })

export const frameAt = (mem: Memory, block: Block): Frame | undefined => mem[block.stamp][block.index]

// The blocks at or below a label, level by level in lattice order and each level in allocation order, as Memory.hs's getBlocksBelow lists them.
export const blocksBelow = (label: Label, mem: Memory): Block[] => labelsBelow(label).flatMap((stamp) => mem[stamp].map((_, index) => ({ index, stamp })))

const withFrame = (mem: Memory, block: Block, frame: Frame): Memory => {
  const level = mem[block.stamp].slice()
  level[block.index] = frame
  return { ...mem, [block.stamp]: level }
}

// Primitives.hs's alloc: a frame of `size` copies of `atom` at the stamp's level, refused below zero or above 42.
export const alloc = (size: number, label: Label, stamp: Label, atom: Atom, mem: Memory): { block: Block; mem: Memory } | undefined => {
  if (take('alloc size', size < 0 || size > 42)) return undefined
  const block = { index: mem[stamp].length, stamp }
  return { block, mem: { ...mem, [stamp]: [...mem[stamp], { stamp, label, atoms: Array.from({ length: size }, () => atom) }] } }
}

// The memory with one cell of a frame replaced, its offset already checked to lie inside the frame.
const storeAt = (mem: Memory, ptr: Pointer, frame: Frame, atom: Atom): Memory => {
  const atoms = frame.atoms.slice()
  atoms[ptr.offset] = atom
  return withFrame(mem, ptr.block, { ...frame, atoms })
}

// A key naming a value apart from every other, so two values are the same where their keys are.
const keyOf = (value: Value): string => {
  if (value.kind === 'int') return `int ${value.n}`
  if (value.kind === 'lab') return `lab ${value.label}`
  return `ptr ${value.ptr.block.stamp} ${value.ptr.block.index} ${value.ptr.offset}`
}

export const sameValue = (a: Value, b: Value): boolean => keyOf(a) === keyOf(b)

const evalBinop = (binop: Binop, a: Value, b: Value): Value | undefined => {
  if (binop === 'eq') return { kind: 'int', n: sameValue(a, b) ? 1 : 0 }
  if (a.kind === 'int' && b.kind === 'int') {
    if (binop === 'add') return { kind: 'int', n: a.n + b.n }
    if (binop === 'mult') return { kind: 'int', n: a.n * b.n }
  }
  if (a.kind === 'lab' && b.kind === 'lab') {
    if (binop === 'join') return { kind: 'lab', label: lub(a.label, b.label) }
    if (binop === 'flowsTo') return { kind: 'int', n: flows(a.label, b.label) }
  }
  return undefined
}

const setReg = (regs: Atom[], index: number, atom: Atom): Atom[] | undefined => {
  if (take('register', index < 0 || index >= regs.length)) return undefined
  const next = regs.slice()
  next[index] = atom
  return next
}

// A rule's result label, which every instruction writing a value has, so a rule without one refuses the step as Machine.hs's pattern does.
const ruled = (table: Table, kind: Kind, labs: Label[], pc: Label): { result: Label; pc: Label } | undefined => {
  const applied = applyRule(table, kind, labs, pc)
  if (!present(`${kind} allows`, applied) || !applied.result) return undefined
  return { result: applied.result, pc: applied.pc }
}

const pcOnly = (table: Table, kind: Kind, labs: Label[], pc: Label): Label | undefined => {
  const applied = applyRule(table, kind, labs, pc)
  if (!present(`${kind} allows`, applied)) return undefined
  return applied.pc
}

const intIn = (atom: Atom | undefined): atom is Atom & { value: { kind: 'int'; n: number } } => Boolean(atom && atom.value.kind === 'int')
const ptrIn = (atom: Atom | undefined): atom is Atom & { value: { kind: 'ptr'; ptr: Pointer } } => Boolean(atom && atom.value.kind === 'ptr')
const labIn = (atom: Atom | undefined): atom is Atom & { value: { kind: 'lab'; label: Label } } => Boolean(atom && atom.value.kind === 'lab')

// One step under a rule table, or undefined where the machine stops, as Machine.hs's exec' runs it.
export const exec = (table: Table, s: State, instruction: Instr): State | undefined => {
  const { pc, regs, mem, stack } = s
  const next = (label: Label): PcAtom => ({ addr: pc.addr + 1, label })
  const write = (r: number, atom: Atom, label: Label, extra?: Partial<State>): State | undefined => {
    const written = setReg(regs, r, atom)
    return written ? { ...s, ...extra, regs: written, pc: next(label) } : undefined
  }
  switch (instruction.op) {
    case 'Lab': {
      const source = regs[instruction.r1]
      if (!present('Lab source', source)) return undefined
      const rule = ruled(table, 'LAB', [], pc.label)
      return rule && write(instruction.r2, { value: { kind: 'lab', label: source.label }, label: rule.result }, rule.pc)
    }
    case 'PcLab': {
      const rule = ruled(table, 'PCLAB', [], pc.label)
      return rule && write(instruction.r1, { value: { kind: 'lab', label: pc.label }, label: rule.result }, rule.pc)
    }
    case 'MLab': {
      const source = regs[instruction.r1]
      if (!checks('MLab pointer', source, ptrIn)) return undefined
      const frame = frameAt(mem, source.value.ptr.block)
      if (!present('MLab frame', frame)) return undefined
      const rule = ruled(table, 'MLAB', [source.label, frame.label], pc.label)
      return rule && write(instruction.r2, { value: { kind: 'lab', label: frame.label }, label: rule.result }, rule.pc)
    }
    case 'PutLab': {
      const rule = ruled(table, 'PUTLAB', [], pc.label)
      return rule && write(instruction.r1, { value: { kind: 'lab', label: instruction.label }, label: rule.result }, rule.pc)
    }
    case 'BCall': {
      const target = regs[instruction.r1]
      const returned = regs[instruction.r2]
      if (!checks('BCall target', target, intIn)) return undefined
      if (!checks('BCall label', returned, labIn)) return undefined
      const rule = ruled(table, 'BCALL', [target.label, returned.label], pc.label)
      if (!rule) return undefined
      const frame: StackFrame = { pc: { addr: pc.addr + 1, label: rule.result }, label: returned.value.label, regs, ret: instruction.r3 }
      return { ...s, stack: [frame, ...stack], pc: { addr: target.value.n, label: rule.pc } }
    }
    case 'BRet': {
      const [frame, ...rest] = stack
      if (!present('BRet frame', frame)) return undefined
      const result = regs[frame.ret]
      if (!present('BRet result', result)) return undefined
      const rule = ruled(table, 'BRET', [result.label, frame.label, frame.pc.label], pc.label)
      if (!rule) return undefined
      const restored = setReg(frame.regs, frame.ret, { value: result.value, label: rule.result })
      return restored ? { ...s, stack: rest, regs: restored, pc: { addr: frame.pc.addr, label: rule.pc } } : undefined
    }
    case 'Alloc': {
      const size = regs[instruction.r1]
      const label = regs[instruction.r2]
      if (!checks('Alloc size register', size, intIn)) return undefined
      if (!checks('Alloc label register', label, labIn)) return undefined
      const rule = ruled(table, 'ALLOC', [size.label, label.label, label.value.label], pc.label)
      if (!rule) return undefined
      const stamp = lub(lub(size.label, label.label), pc.label)
      const made = alloc(size.value.n, label.value.label, stamp, { value: { kind: 'int', n: 0 }, label: 'L' }, mem)
      if (!made) return undefined
      return write(instruction.r3, { value: { kind: 'ptr', ptr: { block: made.block, offset: 0 } }, label: rule.result }, rule.pc, { mem: made.mem })
    }
    case 'Load': {
      const source = regs[instruction.r1]
      if (!checks('Load pointer', source, ptrIn)) return undefined
      const frame = frameAt(mem, source.value.ptr.block)
      if (!present('Load frame', frame)) return undefined
      const atom = frame.atoms[source.value.ptr.offset]
      if (!present('Load cell', atom)) return undefined
      const rule = ruled(table, 'LOAD', [source.label, frame.label, atom.label], pc.label)
      return rule && write(instruction.r2, { value: atom.value, label: rule.result }, rule.pc)
    }
    case 'Store': {
      const target = regs[instruction.r1]
      const value = regs[instruction.r2]
      if (!checks('Store pointer', target, ptrIn)) return undefined
      if (!present('Store value', value)) return undefined
      const frame = frameAt(mem, target.value.ptr.block)
      if (!present('Store frame', frame)) return undefined
      const rule = ruled(table, 'STORE', [target.label, frame.label, value.label], pc.label)
      if (!rule) return undefined
      if (take('store offset', target.value.ptr.offset < 0 || target.value.ptr.offset >= frame.atoms.length)) return undefined
      return { ...s, mem: storeAt(mem, target.value.ptr, frame, { value: value.value, label: rule.result }), pc: next(rule.pc) }
    }
    case 'Write': {
      const target = regs[instruction.r1]
      const value = regs[instruction.r2]
      if (!checks('Write pointer', target, ptrIn)) return undefined
      if (!present('Write value', value)) return undefined
      const frame = frameAt(mem, target.value.ptr.block)
      if (!present('Write frame', frame)) return undefined
      const old = frame.atoms[target.value.ptr.offset]
      if (!present('Write cell', old)) return undefined
      const rule = ruled(table, 'WRITE', [target.label, frame.label, value.label, old.label], pc.label)
      if (!rule) return undefined
      return { ...s, mem: storeAt(mem, target.value.ptr, frame, { value: value.value, label: rule.result }), pc: next(rule.pc) }
    }
    case 'Upgrade': {
      const target = regs[instruction.r1]
      const label = regs[instruction.r2]
      if (!checks('Upgrade pointer', target, ptrIn)) return undefined
      if (!checks('Upgrade label', label, labIn)) return undefined
      const frame = frameAt(mem, target.value.ptr.block)
      if (!present('Upgrade frame', frame)) return undefined
      const old = frame.atoms[target.value.ptr.offset]
      if (!present('Upgrade cell', old)) return undefined
      const rule = ruled(table, 'UPGRADE', [target.label, frame.label, old.label, label.value.label, label.label], pc.label)
      if (!rule) return undefined
      return { ...s, mem: storeAt(mem, target.value.ptr, frame, { value: old.value, label: rule.result }), pc: next(rule.pc) }
    }
    case 'Jump': {
      const target = regs[instruction.r1]
      if (!checks('Jump target', target, intIn)) return undefined
      const label = pcOnly(table, 'JUMP', [target.label], pc.label)
      return label === undefined ? undefined : { ...s, pc: { addr: target.value.n, label } }
    }
    case 'Bnz': {
      const test = regs[instruction.r1]
      if (!checks('Bnz test', test, intIn)) return undefined
      const label = pcOnly(table, 'BNZ', [test.label], pc.label)
      if (label === undefined) return undefined
      return { ...s, pc: { addr: take('Bnz zero', test.value.n === 0) ? pc.addr + 1 : pc.addr + instruction.n, label } }
    }
    case 'PSetOff': {
      const source = regs[instruction.r1]
      const offset = regs[instruction.r2]
      if (!checks('PSetOff pointer', source, ptrIn)) return undefined
      if (!checks('PSetOff offset', offset, intIn)) return undefined
      const rule = ruled(table, 'PSETOFF', [source.label, offset.label], pc.label)
      return rule && write(instruction.r3, { value: { kind: 'ptr', ptr: { block: source.value.ptr.block, offset: offset.value.n } }, label: rule.result }, rule.pc)
    }
    case 'Put': {
      const rule = ruled(table, 'PUT', [], pc.label)
      return rule && write(instruction.r1, { value: { kind: 'int', n: instruction.n }, label: rule.result }, rule.pc)
    }
    case 'BinOp': {
      const a = regs[instruction.r1]
      const b = regs[instruction.r2]
      if (!present('BinOp first', a) || !present('BinOp second', b)) return undefined
      const rule = ruled(table, 'BINOP', [a.label, b.label], pc.label)
      const value = evalBinop(instruction.binop, a.value, b.value)
      if (!rule || !present('BinOp value', value)) return undefined
      return write(instruction.r3, { value, label: rule.result }, rule.pc)
    }
    case 'Noop': {
      const label = pcOnly(table, 'NOOP', [], pc.label)
      return label === undefined ? undefined : { ...s, pc: next(label) }
    }
    case 'MSize': {
      const source = regs[instruction.r1]
      if (!checks('MSize pointer', source, ptrIn)) return undefined
      const frame = frameAt(mem, source.value.ptr.block)
      if (!present('MSize frame', frame)) return undefined
      const rule = ruled(table, 'MSIZE', [source.label, frame.label], pc.label)
      return rule && write(instruction.r2, { value: { kind: 'int', n: frame.atoms.length }, label: rule.result }, rule.pc)
    }
    case 'PGetOff': {
      const source = regs[instruction.r1]
      if (!checks('PGetOff pointer', source, ptrIn)) return undefined
      const rule = ruled(table, 'PGETOFF', [source.label], pc.label)
      return rule && write(instruction.r2, { value: { kind: 'int', n: source.value.ptr.offset }, label: rule.result }, rule.pc)
    }
    case 'Mov': {
      const source = regs[instruction.r1]
      if (!present('Mov source', source)) return undefined
      const rule = ruled(table, 'MOV', [source.label], pc.label)
      return rule && write(instruction.r2, { value: source.value, label: rule.result }, rule.pc)
    }
  }
}

// One step from the instruction the pc points at.
export const step = (table: Table, s: State): State | undefined => {
  const instruction = s.imem[s.pc.addr]
  if (!present('pc', instruction)) return undefined
  return exec(table, s, instruction)
}
