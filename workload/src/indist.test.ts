import { describe, expect, it } from 'vite-plus/test'
import { indist, ssni, wellFormed } from './indist.ts'
import { type Atom, type Frame, type Instr, type StackFrame, type State, emptyMemory, taken } from './machine.ts'
import { type Label, defaultTable } from './rules.ts'

const int = (n: number, label: Label = 'L'): Atom => ({ value: { kind: 'int', n }, label })
const lab = (of: Label, label: Label = 'L'): Atom => ({ value: { kind: 'lab', label: of }, label })
const ptr = (index: number, offset: number, label: Label = 'L', stamp: Label = 'L'): Atom => ({ value: { kind: 'ptr', ptr: { block: { index, stamp }, offset } }, label })
const regsOf = (...atoms: Atom[]): Atom[] => [...atoms, ...Array.from({ length: 10 - atoms.length }, () => int(0))]
const frame = (label: Label, atoms: Atom[], stamp: Label = 'L'): Frame => ({ stamp, label, atoms })
const call = (ret: number, pcl: Label = 'L', label: Label = 'H'): StackFrame => ({ pc: { addr: 1, label: pcl }, label, regs: regsOf(), ret })
const state = (parts: Partial<State>): State => ({ imem: [], mem: emptyMemory(), stack: [], regs: regsOf(), pc: { addr: 0, label: 'L' }, ...parts })
const high = { addr: 0, label: 'H' as const }
const noop: Instr = { op: 'Noop' }
const halt: Instr = { op: 'Halt' }

describe('All Indistinguishability Tests', () => {
  describe(
    'indist',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/indist.ts|indist|0|flowsTo(frame.pc.label, obs)',
            basis: 'aed9ea20cd97e88edc3c210b28e8a3ed17e2c99fd9853f218ef69878d7881caf',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: "same-result|src/indist.ts|indist|0|take('atom low', flowsTo(a.label, obs))",
            basis: '4e0127c5bb01a35bd9d37318ab0b98987f14b8676ca30075440bec3060367ee0',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|!indistStack(obs, a, b)',
            basis: '8eaf002204c5c7a67174d77a518c693526bb75fa3fcaf6d76a80ff440eaabb38',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|!indistMemory(obs, a.mem, b.mem)',
            basis: '2c9d42e907b974d80f0e9ac18a134995b5392aff70ea8ebd648d956ff1497d01',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|!flowsTo(a.label, obs)',
            basis: '8dc384bad4a407adf4ae2917c0fe949dcf3ba67e4bb8aea124161124af7d427b',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|a.every((x, i) => same(x, b[i] as T))',
            basis: '0904d3626eedf7b19778a1d948a087ea53d107618aac2948db653219774fa451',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|3|flowsTo(a.pc.label, obs)',
            basis: 'bdce3c80957adcb0023a2a118a6ff09d0615cac2aedaf1f3eb3183aa89b21a94',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|!indistStack(obs, a, b)',
            basis: '9937ab4b2e7f9900dfcd0e418a746590c2547b53f6bc3f8d6294ffe0d5995967',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|4|flowsTo(a.pc.label, obs)',
            basis: 'ea83fea5034a9ce204f98328b0791f63df6ec0759453816aaa32e9e20be88966',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|sameList(a.regs, b.regs, indistAtom(obs))',
            basis: 'f25d3d3499c0a71f081f599d911e8a2dde16ed1c951134d13f5afe535c6c860c',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|same(x, b[i] as T)',
            basis: 'eec0b520401e092f422fe22b5e057a56e4ce3d2d141069b3ca1829c37ec5df84',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|!indistMemory(obs, a.mem, b.mem)',
            basis: 'd767f5d1544ec7ced674c0d2348a0991145fc9ad918005b35294be15295ca5dc',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|!flowsTo(a.label, obs) %7C%7C sameList(a.atoms, b.atoms, indistAtom(obs))',
            basis: '5d6dcb9bea08a61b20e181e503f726e65cd5c63cb6b60b90bef7e57a8b217dd3',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|a.addr === b.addr',
            basis: '3264ca0c90e4020e14714f33ef2bd2ea2067d07e41c1def09ec2499a132bba89',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|2|flowsTo(a.pc.label, obs)',
            basis: 'dc2e850a5faf3ca0db5f46d53ce5d35db515731704b57f3bb8b3316e73ae45af',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|!sameInstructions(a, b)',
            basis: '3f298d29fce192952b2f424019b4bf4108ef7635c32f904a43487f0a4e0091fa',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|1|flowsTo(a.pc.label, obs)',
            basis: '394258faefc52b1d21d011c60a495c7b94a85528d0cb27252344d077f76016b7',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|a.every((x, i) => same(x, b[i] as T))',
            basis: '02a6ac85e461403e757cf6985784dc777149daae9d539d03bef2505336f08d93',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|flowsTo(b.pc.label, obs)',
            basis: '1c55fad6115480e783c61b3fc5e10d68010d525f51e26e6b2199de714eb45847',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|flowsTo(a.pc.label, obs)',
            basis: '00243d7224a6245d810a94d90de4c49acb572c4df8ad851e007e2a90503aa56c',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|same(x, b[i] as T)',
            basis: '11ec9e6bb119c6f0a8df67bf5e8ab38ef4a2ef65d7bb9e134b7cc6fa6136e067',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
          {
            id: 'same-result|src/indist.ts|indist|0|sameList(a.regs, b.regs, indistAtom(obs))',
            basis: 'c54ecb212bcddc5cf44b3682494d61c8b19f5d025ace05822c678c9663bfa63a',
            reason: 'indist answers yes or no, so the paths through its checks share one of the two answers, and its pure checks give the same answer whichever of them runs first',
          },
        ],
      },
    },
    () => {
      it('tells apart states whose code differs', { meta: { steps: 2 } }, () => {
        expect(indist('L', state({ imem: [noop] }), state({ imem: [halt] }))).toBe(false)
      })

      it('tells a low pc from a high one', { meta: { steps: 43 } }, () => {
        expect(indist('L', state({}), state({ pc: high }))).toBe(false)
      })

      it('tells a high pc from a low one', { meta: { steps: 45 } }, () => {
        expect(indist('L', state({ pc: high }), state({}))).toBe(false)
      })

      it('ignores registers under two high pcs', { meta: { steps: 44 } }, () => {
        expect(indist('L', state({ pc: high, regs: regsOf(int(1)) }), state({ pc: { addr: 3, label: 'H' }, regs: regsOf(int(2)) }))).toBe(true)
      })

      it('ignores what a frame pushed in secret holds under a low pc', { meta: { steps: 120 } }, () => {
        expect(indist('L', state({ stack: [call(0, 'H')] }), state({ stack: [call(1, 'H')] }))).toBe(true)
      })

      it('compares what a frame pushed in public holds', { meta: { steps: 116 } }, () => {
        expect(indist('L', state({ stack: [call(0)] }), state({ stack: [call(1)] }))).toBe(false)
      })

      it('compares every frame of the first stack under a low pc', { meta: { steps: 36 } }, () => {
        expect(indist('L', state({ stack: [call(0, 'H'), call(0)] }), state({ stack: [call(0)] }))).toBe(false)
      })

      it('compares every frame of the second stack under a low pc', { meta: { steps: 36 } }, () => {
        expect(indist('L', state({ stack: [call(0)] }), state({ stack: [call(0, 'H'), call(0)] }))).toBe(false)
      })

      it('tells a frame saved at a public pc from one saved at a secret pc', { meta: { steps: 45 } }, () => {
        expect(indist('L', state({ stack: [call(0)] }), state({ stack: [call(0, 'H')] }))).toBe(false)
      })

      it('compares a frame pushed in public against one pushed in secret', { meta: { steps: 47 } }, () => {
        expect(indist('L', state({ stack: [call(0, 'H')] }), state({ stack: [call(0)] }))).toBe(false)
      })

      it('crops an empty stack and one of only secret frames alike', { meta: { steps: 47 } }, () => {
        expect(indist('L', state({ pc: high }), state({ pc: high, stack: [call(1, 'H')] }))).toBe(true)
      })

      it('compares the result label a public frame carries', { meta: { steps: 45 } }, () => {
        expect(indist('L', state({ stack: [call(0, 'L', 'H')] }), state({ stack: [call(0, 'L', 'M1')] }))).toBe(false)
      })

      it('compares the registers a public frame saved', { meta: { steps: 53 } }, () => {
        expect(indist('L', state({ stack: [{ ...call(0), regs: regsOf(int(1)) }] }), state({ stack: [{ ...call(0), regs: regsOf(int(2)) }] }))).toBe(false)
      })

      it('crops a high pc stack to its first public frame', { meta: { steps: 139 } }, () => {
        expect(indist('L', state({ pc: high, stack: [call(0, 'H'), call(0)] }), state({ pc: high, stack: [call(1, 'H'), call(4, 'H'), call(0)] }))).toBe(true)
      })

      it('crops a high pc stack with no public frame to nothing', { meta: { steps: 53 } }, () => {
        expect(indist('L', state({ pc: high, stack: [call(0, 'H')] }), state({ pc: high, stack: [call(1, 'H'), call(2, 'H')] }))).toBe(true)
      })

      it('compares the public frames a high pc keeps', { meta: { steps: 124 } }, () => {
        expect(indist('L', state({ pc: high, stack: [call(0)] }), state({ pc: high, stack: [call(1)] }))).toBe(false)
      })
    },
  )

  describe(
    'wellFormed',
    {
      meta: {
        justifies: [
          {
            id: "same-result|src/indist.ts|wellFormed|1|atom.value.kind === 'ptr'",
            basis: 'ec12130b9b20d9d9a8305261306e9dd7f33cf69e5f0ed1e2449500dc815fc87d',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|1|flowsTo(atom.label, obs)',
            basis: '3aec8bf045a60d0add7cf25b610d9ecec4d9849de23108ff3440e10286771d9e',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|0|flowsTo(atom.label, obs)',
            basis: '11b21cfb6242eb7c3f9be6e151f46b9f01bc083f1102b98c34e9741e9860c38b',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|0|flowsTo(frame.pc.label, obs)',
            basis: 'c55c84a809e0eb8d2d74f615efd988a0f21f6c2429ea48d63d14b85f46f02eec',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|0|flowsTo(s.pc.label, obs)',
            basis: '0c7964e7d8bcb8d3459127faa297d54db3a1906c55376d6da0e8f07605df7c6d',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|0|block',
            basis: '8483b7103e0bd3cc35f496f84acdd24d9cb4049b30a4fa70fac374d4e04e2873',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: "same-result|src/indist.ts|wellFormed|0|atom.value.kind === 'ptr'",
            basis: 'e396e7ae1289bc755b8280d02c29fbb4e165517320e9dcc7602cc0db9ac20122',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: "same-result|src/indist.ts|wellFormed|1|take('reach frame low', flowsTo(frame.label, obs))",
            basis: '21e51a95571bc4c0a167425a26ff9a1d89623055ffbe880c92bd7bfe95a5ffc1',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: "same-result|src/indist.ts|wellFormed|0|take('reach frame low', flowsTo(frame.label, obs))",
            basis: 'c0b9260b8ccc0af2bfd9463502684fb6845f1cb92dcde74e431258d950b5f964',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
          {
            id: 'same-result|src/indist.ts|wellFormed|0|frame',
            basis: '8f0d7b8dba3b019ff156b9b904ab5cef791c13b70ade08d9fd784a80be47c52d',
            reason: 'wellFormed answers yes or no, so the paths of its reachability walk share one of the two answers',
          },
        ],
      },
    },
    () => {
      it('refuses a pointer reached after a block seen twice', { meta: { steps: 72 } }, () => {
        const mem = { ...emptyMemory(), L: [frame('L', [int(1)])], H: [frame('L', [int(1)], 'H')] }

        expect(wellFormed(state({ regs: regsOf(ptr(0, 0, 'L', 'H'), ptr(0, 0), ptr(0, 0)), mem }))).toBe(false)
      })

      it('refuses a middle pointer into the other middle', { meta: { steps: 78 } }, () => {
        expect(wellFormed(state({ regs: regsOf(ptr(0, 0, 'M1', 'M2')), mem: { ...emptyMemory(), M2: [frame('L', [], 'M2')] } }))).toBe(false)
      })

      it('refuses a public caller pointing into a secret frame', { meta: { steps: 73 } }, () => {
        expect(wellFormed(state({ stack: [{ ...call(0), regs: regsOf(ptr(0, 0, 'L', 'H')) }], mem: { ...emptyMemory(), H: [frame('L', [], 'H')] } }))).toBe(false)
      })

      it('ignores a secret caller pointing into a secret frame', { meta: { steps: 157 } }, () => {
        expect(wellFormed(state({ stack: [{ ...call(0, 'H'), regs: regsOf(ptr(0, 0, 'L', 'H')) }], mem: { ...emptyMemory(), H: [frame('L', [], 'H')] } }))).toBe(true)
      })

      it('ignores registers under a high pc', { meta: { steps: 65 } }, () => {
        expect(wellFormed(state({ pc: high, regs: regsOf(ptr(0, 0, 'L', 'H')), mem: { ...emptyMemory(), H: [frame('L', [], 'H')] } }))).toBe(true)
      })

      it('ignores a secret pointer into a secret frame', { meta: { steps: 134 } }, () => {
        expect(wellFormed(state({ regs: regsOf(ptr(0, 0, 'H', 'H')), mem: { ...emptyMemory(), H: [frame('L', [], 'H')] } }))).toBe(true)
      })

      it('accepts a pointer to a frame never allocated', { meta: { steps: 152 } }, () => {
        expect(wellFormed(state({ regs: regsOf(ptr(3, 0)) }))).toBe(true)
      })

      it('ignores the pointers a secret frame holds', { meta: { steps: 179 } }, () => {
        const mem = { ...emptyMemory(), L: [frame('H', [ptr(0, 0, 'L', 'H')])], H: [frame('L', [], 'H')] }

        expect(wellFormed(state({ regs: regsOf(ptr(0, 0)), mem }))).toBe(true)
      })
    },
  )

  describe(
    'ssni',
    {
      meta: {
        justifies: [
          {
            id: "no-split|src/indist.ts|ssni|0|take('ssni second low', isLow(b2))",
            basis: '9847a3e0f1b28f8ae5b95b3370e0db066bbe154212bdc256bb6dbc4c9dd83250',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'no-split|src/indist.ts|ssni|0|!flowsTo(a.label, obs)',
            basis: '526d4448bcec433baef8500652d04e9b6e9f00be4ed842879b9fd4b8a451b748',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|take('ssni high to low', isLow(a2))",
            basis: '4344c700b61f2102942ed02e9a48f7f3a918ba5893f1e43ebfe16179dccdc9db',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|take('ssni second low', isLow(b2))",
            basis: '791b67f6c6109e10e4c59c155359ecb1dccb6dd0b13e59eacc62a1e76c112c46',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|take('ssni low start', isLow(a))",
            basis: '0a61b26947207d45e570179d0ebeba9e93eee37fb138c10878ccd194e7d69faa',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'same-result|src/indist.ts|ssni|0|!wellFormed(a)',
            basis: 'bbc6fe567787b10358a535633b01578f20367ac8449732a0804b536dee758589',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'same-result|src/indist.ts|ssni|0|block',
            basis: '6cc8a002c14a738b938c5f766d376f289061914d13615750a8db270dfaa06a2f',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|1|take('ssni low start', isLow(a))",
            basis: 'e49852a4463516e507ef557b988a800a328a8f6c7935d131267d6eb9fc2def2d',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|!present('ssni first steps', a2)",
            basis: 'fe2ad4cecdd07feee1593dd29ecb47a94c42d955c57754eedb098c8bab47e39e',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|take('ssni indist', !indist(obs, a, b))",
            basis: '980aebc4e82cadbfae5f9d1bcfc41cd834cca56c2219a754c111efc58c9430c9',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'same-result|src/indist.ts|ssni|1|!wellFormed(a)',
            basis: '34542a566ea55f315b358a7b9e688c438a32b67a446b14cea885c3c2619def9d',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'same-result|src/indist.ts|ssni|1|block',
            basis: 'e3758762b1d1b3f557b501c099f3ddcac8131b95ff8169a115fbe92df212d6e8',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: "same-result|src/indist.ts|ssni|0|atom.value.kind === 'ptr'",
            basis: '04bd4a6f87c760976b4fd6c2115617b4705792ba0db5fcfb6195a2dd4e6a4f4d',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
          {
            id: 'same-result|src/indist.ts|ssni|0|frame',
            basis: '52c804434fe10a86e6c72aeec45ccdd6db4b28f122d4ef05fbf942daf465c130',
            reason: 'ssni gives one of three verdicts, so the paths and sides of its checks share one of them',
          },
        ],
      },
    },
    () => {
      it('fails a move that drops its source label', { meta: { steps: 471 } }, () => {
        const table = { ...defaultTable, MOV: { ...defaultTable.MOV, result: { kind: 'bot' as const } } }
        const imem: Instr[] = [{ op: 'Mov', r1: 0, r2: 1 }, halt]

        expect(ssni(table, { obs: 'L', a: state({ imem, regs: regsOf(int(1, 'H')) }), b: state({ imem, regs: regsOf(int(2, 'H')) }) })).toBe('failed')
      })

      it('fails a return that lowers a secret result to two public runs', { meta: { steps: 537 } }, () => {
        const table = { ...defaultTable, BRET: { allow: { kind: 'true' as const }, result: { kind: 'lab' as const, index: 1 }, pc: { kind: 'lab' as const, index: 2 } } }
        const parts = { imem: [{ op: 'BRet' }, halt] satisfies Instr[], stack: [call(0, 'L', 'L')], pc: high }

        expect(ssni(table, { obs: 'L', a: state({ ...parts, regs: regsOf(int(1)) }), b: state({ ...parts, regs: regsOf(int(2)) }) })).toBe('failed')
      })

      it('fails a secret store into a public frame by the run that stays high', { meta: { steps: 601 } }, () => {
        const table = { ...defaultTable, STORE: { ...defaultTable.STORE, allow: { kind: 'true' as const } } }
        const parts = {
          imem: [{ op: 'BRet' }, { op: 'Store', r1: 0, r2: 1 }, halt] satisfies Instr[],
          regs: regsOf(ptr(0, 0), int(9)),
          stack: [{ ...call(1), pc: { addr: 2, label: 'L' as const } }],
          mem: { ...emptyMemory(), L: [frame('L', [int(1)])] },
        }

        expect(ssni(table, { obs: 'L', a: state({ ...parts, pc: high }), b: state({ ...parts, pc: { addr: 1, label: 'H' } }) })).toBe('failed')
      })

      it('fails a secret store into a public frame by the first run', { meta: { steps: 273 } }, () => {
        const table = { ...defaultTable, STORE: { ...defaultTable.STORE, allow: { kind: 'true' as const } } }
        const parts = { imem: [{ op: 'Store', r1: 0, r2: 1 }, noop, halt] satisfies Instr[], regs: regsOf(ptr(0, 0), int(9)), mem: { ...emptyMemory(), L: [frame('L', [int(1)])] } }

        expect(ssni(table, { obs: 'L', a: state({ ...parts, pc: high }), b: state({ ...parts, pc: { addr: 1, label: 'H' } }) })).toBe('failed')
      })

      it('discards a pair whose second state alone is not well formed', { meta: { steps: 192 } }, () => {
        const mem = { ...emptyMemory(), M2: [frame('L', [], 'M2')] }
        const imem = [noop, halt]

        expect(ssni(defaultTable, { obs: 'L', a: state({ imem, mem, regs: regsOf(int(0, 'M1')) }), b: state({ imem, mem, regs: regsOf(ptr(0, 0, 'M1', 'M2')) }) })).toBe('discarded')
      })

      it('walks the second state only once the first is well formed', { meta: { steps: 52 } }, () => {
        const imem = [noop, halt]
        const a = state({ imem, regs: regsOf(ptr(0, 0, 'L', 'H')), mem: { ...emptyMemory(), H: [frame('H', [], 'H')] } })
        const b = state({ imem, regs: regsOf(ptr(0, 0)), mem: { ...emptyMemory(), L: [frame('L', [])] } })
        taken.length = 0
        ssni(defaultTable, { obs: 'L', a, b })

        expect(taken).not.toContain('reach frame low:true')
      })

      it('records the first run stopping', { meta: { steps: 362 } }, () => {
        taken.length = 0
        ssni(defaultTable, { obs: 'L', a: state({ imem: [halt] }), b: state({ imem: [halt] }) })

        expect(taken).toContain('ssni first steps:false')
      })

      it('records only its own decisions, dropping those of an earlier check', { meta: { steps: 362 } }, () => {
        taken.push('earlier check:true')
        ssni(defaultTable, { obs: 'L', a: state({ imem: [halt] }), b: state({ imem: [halt] }) })

        expect(taken).not.toContain('earlier check:true')
      })

      it('records the second public run stopping', { meta: { steps: 436 } }, () => {
        const imem: Instr[] = [{ op: 'Alloc', r1: 0, r2: 1, r3: 2 }, halt]
        taken.length = 0
        ssni(defaultTable, { obs: 'L', a: state({ imem, regs: regsOf(int(2, 'H'), lab('L')) }), b: state({ imem, regs: regsOf(int(43, 'H'), lab('L')) }) })

        expect(taken).toContain('ssni second steps:false')
      })

      it('records the second secret run stopping', { meta: { steps: 504 } }, () => {
        const parts = { imem: [{ op: 'BRet' }, halt] satisfies Instr[], regs: regsOf(int(7)), stack: [call(0)] }
        taken.length = 0
        ssni(defaultTable, { obs: 'L', a: state({ ...parts, pc: high }), b: state({ ...parts, pc: { addr: 1, label: 'H' } }) })

        expect(taken).toContain('ssni second steps high:false')
      })
    },
  )
})
