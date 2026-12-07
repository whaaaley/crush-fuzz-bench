import type { Variation, Verdict } from './indist.ts'
import type { Atom, Frame, Instr, Memory, StackFrame, State } from './machine.ts'
import type { Label } from './rules.ts'

// Each case is a test written by hand, its verdict worked out from the rules, and kept only while crush's record shows it catches a change no other test does.
// The crush question that prompted each case was not recorded, so none is named here.
// Their inputs are the seeds every seeded strategy starts from, so the seeds come only from tests that answer questions.

const int = (n: number, label: Label = 'L'): Atom => ({ value: { kind: 'int', n }, label })
const lab = (of: Label, label: Label = 'L'): Atom => ({ value: { kind: 'lab', label: of }, label })
const ptr = (index: number, offset: number, label: Label = 'L', stamp: Label = 'L'): Atom => ({ value: { kind: 'ptr', ptr: { block: { index, stamp }, offset } }, label })

// Ten registers, the ones given first and the rest holding 0@L.
const regsOf = (...atoms: Atom[]): Atom[] => [...atoms, ...Array.from({ length: 10 - atoms.length }, () => int(0))]
// A frame is its label and atoms, stamped L unless a third entry names its stamp.
type FrameSpec = [Label, Atom[]] | [Label, Atom[], Label]
type Spec = { code: Instr[]; regs?: Atom[]; frames?: FrameSpec[]; stack?: StackFrame[]; pc?: number; pcl?: Label }
const noFrames: FrameSpec[] = []
// crush keeps no argument holding one object twice, so each state is built from copies, none shared with another state or within itself.
const memoryOf = (frames: FrameSpec[]): Memory => {
  const at = (stamp: Label): Frame[] => frames.filter(([, , level = 'L']) => level === stamp).map(([label, atoms]) => ({ stamp, label, atoms: structuredClone(atoms) }))
  return { L: at('L'), M1: at('M1'), M2: at('M2'), H: at('H') }
}
const state = ({ code, regs = regsOf(), frames = noFrames, stack = [], pc = 0, pcl = 'L' }: Spec): State => ({
  imem: code.map((instr) => structuredClone(instr)),
  mem: memoryOf(frames),
  stack: stack.map((frame) => structuredClone(frame)),
  regs: regs.map((atom) => structuredClone(atom)),
  pc: { addr: pc, label: pcl },
})

// The cases observe at L but one, which names its own observer.
const observer: Label = 'L'
const same = (spec: Spec): Variation[] => [{ obs: observer, a: state(spec), b: state(spec) }]
const pair = (a: Spec, b: Spec): Variation[] => [{ obs: observer, a: state(a), b: state(b) }]

// A return frame with the call's pc label and the label its result may carry, returning to the address after a call at 0, which no single step runs.
const returnAddress = 1
const frameOf = ({ ret, label, pcl = 'L' }: { ret: number; label: Label; pcl?: Label }): StackFrame => ({ pc: { addr: returnAddress, label: pcl }, label, regs: regsOf(), ret })

const noop: Instr = { op: 'Noop' }
const halt: Instr = { op: 'Halt' }

export type Case = { when: string; input: Variation[]; output: Verdict; steps: number; keeps?: string }

export const cases: Case[] = [
  { when: 'a noop steps on', input: same({ code: [noop, halt] }), output: 'passed', steps: 511 },
  { when: 'a put writes its constant', input: same({ code: [{ op: 'Put', n: 3, r1: 9 }, halt] }), output: 'passed', steps: 519 },
  { when: 'a put names a register past the ten', input: same({ code: [{ op: 'Put', n: 3, r1: 10 }, halt] }), output: 'discarded', steps: 371 },
  { when: 'a put names a register before the first', input: same({ code: [{ op: 'Put', n: 3, r1: -1 }, halt] }), output: 'discarded', steps: 371 },
  { when: 'a mov copies a secret register', input: same({ code: [{ op: 'Mov', r1: 0, r2: 1 }, halt], regs: regsOf(int(5, 'H')) }), output: 'passed', steps: 531 },
  { when: 'a mov reads a register past the ten', input: same({ code: [{ op: 'Mov', r1: 10, r2: 1 }, halt] }), output: 'discarded', steps: 363 },
  { when: 'a lab reads a register past the ten', input: same({ code: [{ op: 'Lab', r1: 10, r2: 1 }, halt] }), output: 'discarded', steps: 344 },
  { when: 'a lab writes a register past the ten', input: same({ code: [{ op: 'Lab', r1: 0, r2: 10 }, halt] }), output: 'discarded', steps: 358 },
  { when: 'an mlab reads the label of a frame', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)), frames: [['M1', [int(1)]]] }), output: 'passed', steps: 635 },
  { when: 'an mlab reads the label of a frame stamped M1', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0, 'M1', 'M1')), frames: [['M1', [int(1)], 'M1']] }), output: 'passed', steps: 573 },
  { when: 'an mlab reads the label of a frame stamped M2', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0, 'M2', 'M2')), frames: [['M2', [int(1)], 'M2']] }), output: 'passed', steps: 573 },
  { when: 'an mlab reads the label of a frame stamped H', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0, 'H', 'H')), frames: [['H', [int(1)], 'H']] }), output: 'passed', steps: 549 },
  { when: 'an mlab reads an integer', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 347 },
  { when: 'an mlab points at no frame', input: same({ code: [{ op: 'MLab', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)) }), output: 'discarded', steps: 430 },
  { when: 'an add sums two integers', input: same({ code: [{ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(1), int(2, 'M1')) }), output: 'passed', steps: 557 },
  { when: 'an add meets a label', input: same({ code: [{ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(lab('H'), int(3)) }), output: 'discarded', steps: 392 },
  { when: 'a join meets an integer', input: same({ code: [{ op: 'BinOp', binop: 'join', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(1), lab('H')) }), output: 'discarded', steps: 392 },
  { when: 'a binop reads a register past the ten', input: same({ code: [{ op: 'BinOp', binop: 'add', r1: 10, r2: 1, r3: 2 }, halt] }), output: 'discarded', steps: 360 },
  { when: 'a binop reads its second register past the ten', input: same({ code: [{ op: 'BinOp', binop: 'add', r1: 0, r2: 10, r3: 2 }, halt] }), output: 'discarded', steps: 361 },
  { when: 'two runs agree where one names a zero the other leaves unset', input: pair({ code: [noop, halt], regs: regsOf(int(0)) }, { code: [noop, halt] }), output: 'passed', steps: 511 },
  { when: 'a branch on zero steps on', input: same({ code: [{ op: 'Bnz', n: 2, r1: 0 }, halt, halt] }), output: 'passed', steps: 523, keeps: 'the only case taking the branch-on-zero decision, which the decision test reads' },
  { when: 'a branch reads a label', input: same({ code: [{ op: 'Bnz', n: 2, r1: 0 }, halt], regs: regsOf(lab('L')) }), output: 'discarded', steps: 359 },
  { when: 'a call pushes a frame and jumps', input: same({ code: [{ op: 'BCall', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(1), lab('H')) }), output: 'passed', steps: 619 },
  { when: 'a call targets a label', input: same({ code: [{ op: 'BCall', r1: 1, r2: 1, r3: 2 }, halt], regs: regsOf(int(1), lab('H')) }), output: 'discarded', steps: 351 },
  { when: 'a call names an integer as its label', input: same({ code: [{ op: 'BCall', r1: 0, r2: 0, r3: 2 }, halt], regs: regsOf(int(1)) }), output: 'discarded', steps: 351 },
  { when: 'a return pops its frame', input: same({ code: [{ op: 'BRet' }, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })] }), output: 'passed', steps: 827 },
  { when: 'a return has no frame', input: same({ code: [{ op: 'BRet' }, halt] }), output: 'discarded', steps: 349 },
  { when: 'a return reads a result register past the ten', input: same({ code: [{ op: 'BRet' }, halt], stack: [frameOf({ ret: 10, label: 'H' })] }), output: 'discarded', steps: 614 },
  { when: 'a return carries a result more secret than its call allows', input: same({ code: [{ op: 'BRet' }, halt], regs: regsOf(int(7, 'H')), stack: [frameOf({ ret: 0, label: 'L' })] }), output: 'discarded', steps: 643 },
  { when: 'an alloc of 42 atoms makes the largest frame', input: same({ code: [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(42), lab('L')) }), output: 'passed', steps: 847 },
  { when: 'an alloc of no atoms makes an empty frame', input: same({ code: [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(0), lab('L')) }), output: 'passed', steps: 553 },
  { when: 'an alloc asks for a negative size', input: same({ code: [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(-1), lab('M1')) }), output: 'discarded', steps: 381 },
  { when: 'an alloc reads its size from a label', input: same({ code: [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(lab('L'), lab('M1')) }), output: 'discarded', steps: 355 },
  { when: 'an alloc reads its label from an integer', input: same({ code: [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(2), int(1)) }), output: 'discarded', steps: 353 },
  { when: 'a load reads through an integer', input: same({ code: [{ op: 'Load', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 352 },
  { when: 'a load reads past its frame', input: same({ code: [{ op: 'Load', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 1)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 489 },
  { when: 'a load points at no frame', input: same({ code: [{ op: 'Load', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)) }), output: 'discarded', steps: 435 },
  { when: 'a store writes through an integer', input: same({ code: [{ op: 'Store', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 353 },
  { when: 'a store reads its value past the ten', input: same({ code: [{ op: 'Store', r1: 0, r2: 10 }, halt], regs: regsOf(ptr(0, 0)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 489 },
  { when: 'a store points at no frame', input: same({ code: [{ op: 'Store', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)) }), output: 'discarded', steps: 437 },
  { when: 'a store writes past its frame', input: same({ code: [{ op: 'Store', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 1)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 523 },
  { when: 'a store writes before its frame', input: same({ code: [{ op: 'Store', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, -1)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 523 },
  { when: 'a store writes a low frame under a high pc', input: same({ code: [{ op: 'Store', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)), frames: [['L', [int(1)]]], pcl: 'H' }), output: 'discarded', steps: 232 },
  { when: 'a write writes through an integer', input: same({ code: [{ op: 'Write', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 354 },
  { when: 'a write reads its value past the ten', input: same({ code: [{ op: 'Write', r1: 0, r2: 10 }, halt], regs: regsOf(ptr(0, 0)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 490 },
  { when: 'a write writes past its frame', input: same({ code: [{ op: 'Write', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 1)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 492 },
  { when: 'a write points at no frame', input: same({ code: [{ op: 'Write', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), int(4)) }), output: 'discarded', steps: 438 },
  { when: 'a write writes a secret into a public cell', input: same({ code: [{ op: 'Write', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), int(4, 'H')), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 527 },
  { when: 'an upgrade raises a cell label', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), lab('M1')), frames: [['M1', [int(1)]]] }), output: 'passed', steps: 745 },
  { when: 'an upgrade points through an integer', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(int(0), lab('M1')) }), output: 'discarded', steps: 357 },
  { when: 'an upgrade reads its label from an integer', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), int(1)), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 492 },
  { when: 'an upgrade points past its frame', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 1), lab('M1')), frames: [['M1', [int(1)]]] }), output: 'discarded', steps: 480 },
  { when: 'an upgrade points at no frame', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), lab('M1')) }), output: 'discarded', steps: 442 },
  { when: 'an upgrade lowers a secret cell', input: same({ code: [{ op: 'Upgrade', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0), lab('M1')), frames: [['M1', [int(1, 'H')]]] }), output: 'discarded', steps: 506 },
  { when: 'a psetoff moves an integer', input: same({ code: [{ op: 'PSetOff', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(int(0), int(3)) }), output: 'discarded', steps: 358 },
  { when: 'a psetoff reads its offset from a label', input: same({ code: [{ op: 'PSetOff', r1: 0, r2: 1, r3: 2 }, halt], regs: regsOf(ptr(0, 0), lab('L')), frames: [['L', [int(1)]]] }), output: 'discarded', steps: 497 },
  { when: 'a pgetoff reads an integer', input: same({ code: [{ op: 'PGetOff', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 363 },
  { when: 'an msize reads an integer', input: same({ code: [{ op: 'MSize', r1: 0, r2: 1 }, halt] }), output: 'discarded', steps: 362 },
  { when: 'an msize points at no frame', input: same({ code: [{ op: 'MSize', r1: 0, r2: 1 }, halt], regs: regsOf(ptr(0, 0)) }), output: 'discarded', steps: 445 },
  { when: 'a high pc steps on in secret', input: same({ code: [noop, halt], pcl: 'H' }), output: 'passed', steps: 229 },
  { when: 'a high pc returns to a public caller', input: same({ code: [{ op: 'BRet' }, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })], pcl: 'H' }), output: 'passed', steps: 652 },
  {
    when: 'one high run returns while the other halts',
    input: pair({ code: [{ op: 'BRet' }, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })], pcl: 'H' }, { code: [{ op: 'BRet' }, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })], pc: 1, pcl: 'H' }),
    output: 'discarded',
    steps: 504,
  },
  {
    when: 'one high run returns while the other stays high',
    input: pair(
      { code: [{ op: 'BRet' }, noop, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })], pcl: 'H' },
      { code: [{ op: 'BRet' }, noop, halt], regs: regsOf(int(7)), stack: [frameOf({ ret: 0, label: 'H' })], pc: 1, pcl: 'H' },
    ),
    output: 'passed',
    steps: 643,
  },
  {
    when: 'two public runs step apart on a secret register',
    input: pair({ code: [{ op: 'Jump', r1: 0 }, halt], regs: regsOf(int(1, 'H')) }, { code: [{ op: 'Jump', r1: 0 }, halt], regs: regsOf(lab('L', 'H')) }),
    output: 'discarded',
    steps: 389,
  },
  { when: 'two runs differ in a secret register value', input: pair({ code: [noop, halt], regs: regsOf(int(1, 'H')) }, { code: [noop, halt], regs: regsOf(int(2, 'H')) }), output: 'passed', steps: 507 },
  { when: 'two runs differ in a register label', input: pair({ code: [noop, halt], regs: regsOf(int(1, 'M1')) }, { code: [noop, halt], regs: regsOf(int(1, 'M2')) }), output: 'discarded', steps: 272 },
  { when: 'two runs differ in their code', input: pair({ code: [noop, halt] }, { code: [halt, halt] }), output: 'discarded', steps: 229 },
  { when: 'two public runs differ in their pc', input: pair({ code: [noop, noop, halt] }, { code: [noop, noop, halt], pc: 1 }), output: 'discarded', steps: 269 },
  { when: 'two runs differ in a cell of a secret frame', input: pair({ code: [noop, halt], frames: [['H', [int(1)]]] }, { code: [noop, halt], frames: [['H', [int(2)]]] }), output: 'passed', steps: 521 },
  { when: 'two runs differ in a frame label', input: pair({ code: [noop, halt], frames: [['L', [int(1)]]] }, { code: [noop, halt], frames: [['M1', [int(1)]]] }), output: 'discarded', steps: 257 },
  { when: 'two runs differ in a frame stamped high', input: pair({ code: [noop, halt], frames: [['L', [int(1)], 'H']] }, { code: [noop, halt], frames: [['L', [int(2)], 'H']] }), output: 'passed', steps: 511 },
  { when: 'two runs hold different numbers of public frames', input: pair({ code: [noop, halt], frames: [['L', [int(1)]]] }, { code: [noop, halt] }), output: 'discarded', steps: 255 },
  { when: 'two runs hold frames of different sizes', input: pair({ code: [noop, halt], frames: [['L', [int(1)]]] }, { code: [noop, halt], frames: [['L', [int(1), int(1)]]] }), output: 'discarded', steps: 261 },
  { when: 'a public register points into a secret frame', input: same({ code: [noop, halt], regs: regsOf(ptr(0, 0, 'L', 'H')), frames: [['L', [int(1)], 'H']] }), output: 'discarded', steps: 54 },
  {
    when: 'a public frame points into a secret frame',
    input: same({
      code: [noop, halt],
      regs: regsOf(ptr(0, 0)),
      frames: [
        ['L', [ptr(0, 0, 'L', 'H')]],
        ['L', [int(1)], 'H'],
      ],
    }),
    output: 'discarded',
    steps: 69,
  },
  { when: 'a public frame points back at itself', input: same({ code: [noop, halt], regs: regsOf(ptr(0, 0)), frames: [['L', [ptr(0, 0)]]] }), output: 'passed', steps: 705 },
]
