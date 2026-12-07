import { describe, expect, it } from 'vite-plus/test'
import { cases } from './holds.cases.ts'
import { ssni } from './indist.ts'
import { type Atom, type Frame, type Instr, type Memory, type State, alloc, blocksBelow, emptyMemory, exec, sameValue, step, taken } from './machine.ts'
import { type Label, type Table, defaultTable, kinds } from './rules.ts'

const int = (n: number, label: Label = 'L'): Atom => ({ value: { kind: 'int', n }, label })
const lab = (of: Label, label: Label = 'L'): Atom => ({ value: { kind: 'lab', label: of }, label })
const ptr = (index: number, offset: number, label: Label = 'L', stamp: Label = 'L'): Atom => ({ value: { kind: 'ptr', ptr: { block: { index, stamp }, offset } }, label })
const regsOf = (...atoms: Atom[]): Atom[] => [...atoms, ...Array.from({ length: 10 - atoms.length }, () => int(0))]
const frame = (label: Label, atoms: Atom[], stamp: Label = 'L'): Frame => ({ stamp, label, atoms })
const memWith = (frames: Frame[]): Memory => ({ ...emptyMemory(), L: frames })
const start = (state: Partial<State>): State => ({ imem: [], mem: emptyMemory(), stack: [], regs: regsOf(), pc: { addr: 0, label: 'L' }, ...state })
// Every decision the machine and the property name, with the check of each rule that can refuse.
const decisions = [
  'alloc size',
  'store offset',
  'register',
  'Lab source',
  'MLab pointer',
  'MLab frame',
  'BCall target',
  'BCall label',
  'BRet frame',
  'BRet result',
  'Alloc size register',
  'Alloc label register',
  'Load pointer',
  'Load frame',
  'Load cell',
  'Store pointer',
  'Store value',
  'Store frame',
  'Write pointer',
  'Write value',
  'Write frame',
  'Write cell',
  'Upgrade pointer',
  'Upgrade label',
  'Upgrade frame',
  'Upgrade cell',
  'Jump target',
  'Bnz test',
  'Bnz zero',
  'PSetOff pointer',
  'PSetOff offset',
  'BinOp first',
  'BinOp second',
  'BinOp value',
  'MSize pointer',
  'MSize frame',
  'PGetOff pointer',
  'Mov source',
  'pc',
  'list length',
  'atom labels',
  'atom low',
  'frame labels',
  'stack frame low',
  'imem',
  'state pc low',
  'reach frame low',
  'ssni well formed',
  'ssni indist',
  'ssni first steps',
  'ssni low start',
  'ssni second steps',
  'ssni high to low',
  'ssni second steps high',
  'ssni second low',
  ...kinds.filter((kind) => defaultTable[kind].allow.kind !== 'true').map((kind) => `${kind} allows`),
]
const run = (instruction: Instr, state: Partial<State> = {}): State | undefined => exec(defaultTable, start(state), instruction)

describe('All Machine Tests', () => {
  describe('emptyMemory', () => {
    it('holds no frame at any level', { meta: { steps: 0 } }, () => {
      expect(emptyMemory()).toEqual({ L: [], M1: [], M2: [], H: [] })
    })
  })

  describe('blocksBelow', () => {
    it('lists the blocks at or below a label, level by level in allocation order', { meta: { steps: 12 } }, () => {
      const mem = { L: [frame('L', [])], M1: [frame('L', [], 'M1'), frame('L', [], 'M1')], M2: [frame('L', [], 'M2')], H: [] }

      expect(blocksBelow('M1', mem)).toEqual([
        { index: 0, stamp: 'L' },
        { index: 0, stamp: 'M1' },
        { index: 1, stamp: 'M1' },
      ])
    })
  })

  describe('sameValue', () => {
    it('tells apart pointers into the same block at different offsets', { meta: { steps: 4 } }, () => {
      expect(sameValue({ kind: 'ptr', ptr: { block: { index: 0, stamp: 'L' }, offset: 0 } }, { kind: 'ptr', ptr: { block: { index: 0, stamp: 'L' }, offset: 1 } })).toBe(false)
    })
  })

  describe(
    'alloc',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/machine.ts|alloc|0|size < 0',
            basis: 'e52737512506837fdfd67f691a2682a188dfd943aaae30c8a4f9bb17a5ebf279',
            reason: 'alloc refuses a size below zero and a size above 42 alike',
          },
        ],
      },
    },
    () => {
      it('refuses a size above 42', { meta: { steps: 2 } }, () => {
        expect(alloc(43, 'L', 'L', int(0), emptyMemory())).toBeUndefined()
      })

      it('refuses a negative size', { meta: { steps: 2 } }, () => {
        expect(alloc(-1, 'L', 'L', int(0), emptyMemory())).toBeUndefined()
      })

      it('appends a frame after those already at its stamp', { meta: { steps: 2 } }, () => {
        const mem = { ...emptyMemory(), M2: [frame('L', [], 'M2')] }

        expect(alloc(2, 'M1', 'M2', int(0), mem)).toEqual({ block: { index: 1, stamp: 'M2' }, mem: { ...mem, M2: [frame('L', [], 'M2'), frame('M1', [int(0), int(0)], 'M2')] } })
      })
    },
  )

  describe(
    'exec',
    {
      meta: {
        justifies: [
          {
            id: "same-result|src/machine.ts|exec|0|case 'BinOp':",
            basis: '3dc6f32f319cb144d2a3c5529f14222271926a1ba23704db0a5b6312cc6012b9',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|b.kind === 'lab'",
            basis: '8819ea10459e364891b495d29606f4f4d384bf4db00e20e1dfd15bdece740f43',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|a.kind === 'int'",
            basis: '5a64a6a5d8e4ef974467b0123c20315e905af96c2fac349a8ae19291ab7e4da4',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|b.kind === 'int'",
            basis: '72df53fdbf7883c8cac557cc0eafba1d90fdcde8fe5670d9689e51b8a6ab6b6f',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|case 'Put':",
            basis: 'fa68f2763e70ff721ba154aff48ba1dac9998bc986b9548c46730c364490303f',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|case 'Jump':",
            basis: 'ebbdf425b3c6084fa71676430b69065ce8ffb747d64c8ac046d9b2ed7a44b517',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|case 'BRet':",
            basis: '51620bc72a6c95940077f126248350b077a2ffb071cbd30d2a40b45e41835c87',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|case 'BCall':",
            basis: '0e77a33a4ee2d026ab41fd19e5b9fa58c4983227d987191e5151eb91abe4df89',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
          {
            id: "same-result|src/machine.ts|exec|0|case 'MLab':",
            basis: 'fdb06fa9d2079a052daf600fd84c5116c43fb9298038489109c30199e9801d31',
            reason: 'exec gives no state on every refusal, so the paths of the checks that refuse share that result',
          },
        ],
      },
    },
    () => {
      it('writes a register label as a lab value', { meta: { steps: 16 } }, () => {
        expect(run({ op: 'Lab', r1: 0, r2: 1 }, { regs: regsOf(int(1, 'M1')) })).toEqual(start({ regs: regsOf(int(1, 'M1'), lab('M1')), pc: { addr: 1, label: 'L' } }))
      })

      it('writes the pc label as a lab value', { meta: { steps: 16 } }, () => {
        expect(run({ op: 'PcLab', r1: 0 }, { pc: { addr: 0, label: 'M1' } })).toEqual(start({ regs: regsOf(lab('M1')), pc: { addr: 1, label: 'M1' } }))
      })

      it('writes a frame label as a lab value', { meta: { steps: 23 } }, () => {
        const mem = memWith([frame('M1', [int(1)])])

        expect(run({ op: 'MLab', r1: 0, r2: 1 }, { regs: regsOf(ptr(0, 0)), mem })).toEqual(start({ regs: regsOf(ptr(0, 0), lab('M1')), mem, pc: { addr: 1, label: 'L' } }))
      })

      it('writes the label an instruction names', { meta: { steps: 18 } }, () => {
        expect(run({ op: 'PutLab', label: 'M2', r1: 0 })).toEqual(start({ regs: regsOf(lab('M2')), pc: { addr: 1, label: 'L' } }))
      })

      it('pushes a return frame and jumps under the target label', { meta: { steps: 38 } }, () => {
        const regs = regsOf(int(5, 'M1'), lab('H'))

        expect(run({ op: 'BCall', r1: 0, r2: 1, r3: 2 }, { regs, pc: { addr: 2, label: 'L' } })).toEqual(start({ regs, stack: [{ pc: { addr: 3, label: 'L' }, label: 'H', regs, ret: 2 }], pc: { addr: 5, label: 'M1' } }))
      })

      it('pops a return frame, writing the result at its label', { meta: { steps: 54 } }, () => {
        const stack = [{ pc: { addr: 3, label: 'L' as const }, label: 'H' as const, regs: regsOf(), ret: 1 }]

        expect(run({ op: 'BRet' }, { regs: regsOf(int(0), int(7, 'M1')), stack })).toEqual(start({ regs: regsOf(int(0), int(7, 'H')), pc: { addr: 3, label: 'L' } }))
      })

      it('allocates at the size label and points at the new frame', { meta: { steps: 46 } }, () => {
        const result = run({ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(2, 'M2'), lab('M1')) })

        expect(result).toEqual(start({ regs: regsOf(int(2, 'M2'), lab('M1'), ptr(0, 0, 'M2', 'M2')), mem: { ...emptyMemory(), M2: [frame('M1', [int(0), int(0)], 'M2')] }, pc: { addr: 1, label: 'L' } }))
      })

      it('loads a cell at its own label', { meta: { steps: 43 } }, () => {
        const mem = memWith([frame('L', [int(1), int(2, 'M2')])])

        expect(run({ op: 'Load', r1: 0, r2: 1 }, { regs: regsOf(ptr(0, 1)), mem })).toEqual(start({ regs: regsOf(ptr(0, 1), int(2, 'M2')), mem, pc: { addr: 1, label: 'L' } }))
      })

      it('stores a value at its own label', { meta: { steps: 46 } }, () => {
        const regs = regsOf(ptr(0, 0), int(4, 'M1'))

        expect(run({ op: 'Store', r1: 0, r2: 1 }, { regs, mem: memWith([frame('L', [int(1)])]) })).toEqual(start({ regs, mem: memWith([frame('L', [int(4, 'M1')])]), pc: { addr: 1, label: 'L' } }))
      })

      it('writes a value at the old cell label', { meta: { steps: 60 } }, () => {
        const regs = regsOf(ptr(0, 0), int(4))

        expect(run({ op: 'Write', r1: 0, r2: 1 }, { regs, mem: memWith([frame('M1', [int(1, 'M1')])]) })).toEqual(start({ regs, mem: memWith([frame('M1', [int(4, 'M1')])]), pc: { addr: 1, label: 'L' } }))
      })

      it('upgrades a cell label and keeps its value', { meta: { steps: 79 } }, () => {
        const regs = regsOf(ptr(0, 0), lab('H'))

        expect(run({ op: 'Upgrade', r1: 0, r2: 1 }, { regs, mem: memWith([frame('L', [int(1)])]) })).toEqual(start({ regs, mem: memWith([frame('L', [int(1, 'H')])]), pc: { addr: 1, label: 'L' } }))
      })

      it('jumps under the target label', { meta: { steps: 30 } }, () => {
        const regs = regsOf(int(4, 'M1'))

        expect(run({ op: 'Jump', r1: 0 }, { regs })).toEqual(start({ regs, pc: { addr: 4, label: 'M1' } }))
      })

      it('branches by its offset on nonzero', { meta: { steps: 33 } }, () => {
        const regs = regsOf(int(1, 'M2'))

        expect(run({ op: 'Bnz', n: 3, r1: 0 }, { regs, pc: { addr: 2, label: 'L' } })).toEqual(start({ regs, pc: { addr: 5, label: 'M2' } }))
      })

      it('steps on at zero', { meta: { steps: 31 } }, () => {
        expect(run({ op: 'Bnz', n: 3, r1: 0 }, { pc: { addr: 2, label: 'L' } })).toEqual(start({ pc: { addr: 3, label: 'L' } }))
      })

      it('moves a pointer to an offset', { meta: { steps: 43 } }, () => {
        expect(run({ op: 'PSetOff', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(ptr(0, 0), int(3, 'M1')) })).toEqual(start({ regs: regsOf(ptr(0, 0), int(3, 'M1'), ptr(0, 3, 'M1')), pc: { addr: 1, label: 'L' } }))
      })

      it('puts a constant', { meta: { steps: 29 } }, () => {
        expect(run({ op: 'Put', n: 5, r1: 3 })).toEqual(start({ regs: regsOf(int(0), int(0), int(0), int(5)), pc: { addr: 1, label: 'L' } }))
      })

      it('adds two integers', { meta: { steps: 51 } }, () => {
        expect(run({ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(2), int(3, 'M1')) })?.regs[2]).toEqual(int(5, 'M1'))
      })

      it('multiplies two integers', { meta: { steps: 51 } }, () => {
        expect(run({ op: 'BinOp', binop: 'mult', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(2), int(3)) })?.regs[2]).toEqual(int(6))
      })

      it('joins two labels', { meta: { steps: 55 } }, () => {
        expect(run({ op: 'BinOp', binop: 'join', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('M1'), lab('M2')) })?.regs[2]).toEqual(lab('H'))
      })

      it('gives 0 where a label does not flow to another', { meta: { steps: 56 } }, () => {
        expect(run({ op: 'BinOp', binop: 'flowsTo', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('H'), lab('M1')) })?.regs[2]).toEqual(int(0))
      })

      it('gives 0 for different label values', { meta: { steps: 51 } }, () => {
        expect(run({ op: 'BinOp', binop: 'eq', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('M1'), lab('M2')) })?.regs[2]).toEqual(int(0))
      })

      it('gives 1 for equal label values', { meta: { steps: 51 } }, () => {
        expect(run({ op: 'BinOp', binop: 'eq', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('M1'), lab('M1')) })?.regs[2]).toEqual(int(1))
      })

      it('gives 0 for an integer and a label', { meta: { steps: 50 } }, () => {
        expect(run({ op: 'BinOp', binop: 'eq', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(0), lab('L')) })?.regs[2]).toEqual(int(0))
      })

      it('gives 0 for different integers', { meta: { steps: 49 } }, () => {
        expect(run({ op: 'BinOp', binop: 'eq', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(1), int(2)) })?.regs[2]).toEqual(int(0))
      })

      it('steps a noop on under its pc label', { meta: { steps: 25 } }, () => {
        expect(run({ op: 'Noop' }, { pc: { addr: 0, label: 'M2' } })).toEqual(start({ pc: { addr: 1, label: 'M2' } }))
      })

      it('writes a frame size at the frame label', { meta: { steps: 46 } }, () => {
        const mem = memWith([frame('L', [int(1), int(2)])])

        expect(run({ op: 'MSize', r1: 0, r2: 1 }, { regs: regsOf(ptr(0, 0, 'M1')), mem })).toEqual(start({ regs: regsOf(ptr(0, 0, 'M1'), int(2)), mem, pc: { addr: 1, label: 'M1' } }))
      })

      it('writes a pointer offset at the pointer label', { meta: { steps: 38 } }, () => {
        expect(run({ op: 'PGetOff', r1: 0, r2: 1 }, { regs: regsOf(ptr(0, 3, 'M2')) })?.regs[1]).toEqual(int(3, 'M2'))
      })

      it('copies a register at its label', { meta: { steps: 38 } }, () => {
        expect(run({ op: 'Mov', r1: 0, r2: 1 }, { regs: regsOf(int(5, 'M1')) })?.regs[1]).toEqual(int(5, 'M1'))
      })

      it('refuses every instruction its rule refuses', { meta: { steps: 503 } }, () => {
        const refuse = { kind: 'le' as const, left: { kind: 'pc' as const }, right: { kind: 'bot' as const } }
        const table: Table = { ...defaultTable }
        for (const kind of kinds) table[kind] = { ...defaultTable[kind], allow: refuse }
        const mem = memWith([frame('L', [int(1)])])
        const steps: [Instr, Partial<State>][] = [
          [{ op: 'Lab', r1: 0, r2: 1 }, {}],
          [{ op: 'PcLab', r1: 0 }, {}],
          [
            { op: 'MLab', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [{ op: 'PutLab', label: 'M2', r1: 0 }, {}],
          [{ op: 'BCall', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(5), lab('H')) }],
          [{ op: 'BRet' }, { stack: [{ pc: { addr: 3, label: 'H' }, label: 'H', regs: regsOf(), ret: 1 }] }],
          [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(2), lab('M1')) }],
          [
            { op: 'Load', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [
            { op: 'Store', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [
            { op: 'Write', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [
            { op: 'Upgrade', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0), lab('H')), mem },
          ],
          [{ op: 'Jump', r1: 0 }, {}],
          [{ op: 'Bnz', n: 2, r1: 0 }, {}],
          [
            { op: 'PSetOff', r1: 0, r2: 1, r3: 2 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [{ op: 'Put', n: 5, r1: 0 }, {}],
          [{ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, {}],
          [{ op: 'Noop' }, {}],
          [
            { op: 'MSize', r1: 0, r2: 1 },
            { regs: regsOf(ptr(0, 0)), mem },
          ],
          [{ op: 'PGetOff', r1: 0, r2: 1 }, { regs: regsOf(ptr(0, 0)) }],
          [{ op: 'Mov', r1: 0, r2: 1 }, {}],
        ]
        const results = steps.map(([instruction, state]) => exec(table, start({ ...state, pc: { addr: 0, label: 'H' } }), instruction))

        expect(results).toEqual(steps.map(() => undefined))
      })

      it('gives the rules of the instructions that read no register no labels', { meta: { steps: 75 } }, () => {
        const readsLab1 = { kind: 'lab' as const, index: 0 }
        const table = {
          ...defaultTable,
          LAB: { ...defaultTable.LAB, result: readsLab1 },
          PCLAB: { ...defaultTable.PCLAB, result: readsLab1 },
          PUTLAB: { ...defaultTable.PUTLAB, result: readsLab1 },
          PUT: { ...defaultTable.PUT, result: readsLab1 },
          NOOP: { ...defaultTable.NOOP, pc: readsLab1 },
        }
        const instructions: Instr[] = [{ op: 'PcLab', r1: 0 }, { op: 'PutLab', label: 'H', r1: 0 }, { op: 'Put', n: 1, r1: 0 }, { op: 'Noop' }, { op: 'Lab', r1: 0, r2: 1 }]

        for (const instruction of instructions) expect(() => exec(table, start({}), instruction)).toThrow('Lab1 read past the labels its rule was given')
      })

      it('refuses a writing instruction whose rule names no result label', { meta: { steps: 25 } }, () => {
        expect(exec({ ...defaultTable, PUT: { ...defaultTable.PUT, result: null } }, start({}), { op: 'Put', n: 1, r1: 0 })).toBeUndefined()
      })

      it('refuses an add of an integer and a label', { meta: { steps: 48 } }, () => {
        expect(run({ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(1), lab('L')) })).toBeUndefined()
      })

      it('refuses an add of two labels', { meta: { steps: 50 } }, () => {
        expect(run({ op: 'BinOp', binop: 'add', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('L'), lab('L')) })).toBeUndefined()
      })

      it('refuses a join of a label and an integer', { meta: { steps: 48 } }, () => {
        expect(run({ op: 'BinOp', binop: 'join', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(lab('L'), int(1)) })).toBeUndefined()
      })

      it('refuses a flowsTo of two integers', { meta: { steps: 50 } }, () => {
        expect(run({ op: 'BinOp', binop: 'flowsTo', r1: 0, r2: 1, r3: 2 }, { regs: regsOf(int(1), int(1)) })).toBeUndefined()
      })

      it('refuses a return whose frame holds too few registers for its result', { meta: { steps: 52 } }, () => {
        expect(run({ op: 'BRet' }, { regs: regsOf(int(7)), stack: [{ pc: { addr: 3, label: 'L' }, label: 'H', regs: [], ret: 0 }] })).toBeUndefined()
      })

      it('refuses a jump through a register past the ten', { meta: { steps: 14 } }, () => {
        expect(run({ op: 'Jump', r1: 10 })).toBeUndefined()
      })

      it('refuses an mlab through a register past the ten', { meta: { steps: 5 } }, () => {
        expect(run({ op: 'MLab', r1: 10, r2: 1 })).toBeUndefined()
      })

      it('refuses a call whose label register is past the ten', { meta: { steps: 9 } }, () => {
        expect(run({ op: 'BCall', r1: 0, r2: 10, r3: 2 })).toBeUndefined()
      })

      it('stops at a halt', { meta: { steps: 20 } }, () => {
        expect(run({ op: 'Halt' })).toBeUndefined()
      })

      it('leaves the state it stepped unchanged', { meta: { steps: 46 } }, () => {
        const before = start({ regs: regsOf(ptr(0, 0), int(4)), mem: memWith([frame('L', [int(1)])]) })
        const copy = structuredClone(before)
        exec(defaultTable, before, { op: 'Store', r1: 0, r2: 1 })

        expect(before).toEqual(copy)
      })
    },
  )

  describe('step', () => {
    it('runs the instruction the pc points at', { meta: { steps: 26 } }, () => {
      const imem: Instr[] = [{ op: 'Halt' }, { op: 'Noop' }]

      expect(step(defaultTable, start({ imem, pc: { addr: 1, label: 'L' } }))).toEqual(start({ imem, pc: { addr: 2, label: 'L' } }))
    })

    it('stops where the pc points past the code', { meta: { steps: 1 } }, () => {
      expect(step(defaultTable, start({ imem: [{ op: 'Noop' }], pc: { addr: 1, label: 'L' } }))).toBeUndefined()
    })
  })

  describe('take', () => {
    it('takes every decision over the cases', { meta: { steps: 33681, stepsReason: 'runs every case so each decision the machine and the property make shows its key' } }, () => {
      const keys = new Set<string>()
      for (const { input } of cases) {
        for (const variation of input) {
          taken.length = 0
          ssni(defaultTable, variation)
          for (const key of taken) keys.add(key)
        }
      }
      const missing = decisions.filter((id) => !keys.has(`${id}:true`) && !keys.has(`${id}:false`))
      const unnamed = [...keys].filter((key) => key.startsWith(':'))

      expect({ missing, unnamed }).toEqual({ missing: [], unnamed: [] })
    })
  })
})
