import { describe, expect, it } from 'vite-plus/test'
import { type Label, applyRule, bugsOf, defaultTable, flows, flowsTo, kinds, labelsBelow, lub, meet } from './rules.ts'

describe('All Rules Tests', () => {
  describe(
    'flowsTo',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/rules.ts|flowsTo|0|a === b',
            basis: '77fff819848d5fedf89f5824c30cee27015378fb209ee7b9f4914431be69c25c',
            reason: 'flowsTo answers yes or no, so the paths of the lattice order share one of the two answers',
          },
        ],
      },
    },
    () => {
      it('lets a label flow to itself', { meta: { steps: 2 } }, () => {
        expect(flowsTo('M1', 'M1')).toBe(true)
      })

      it('lets L flow to every label', { meta: { steps: 2 } }, () => {
        expect(flowsTo('L', 'M2')).toBe(true)
      })

      it('lets every label flow to H', { meta: { steps: 2 } }, () => {
        expect(flowsTo('M2', 'H')).toBe(true)
      })

      it('keeps H from flowing down to L', { meta: { steps: 2 } }, () => {
        expect(flowsTo('H', 'L')).toBe(false)
      })
    },
  )

  describe('flows', () => {
    it('gives 1 where the first label flows to the second', { meta: { steps: 3 } }, () => {
      expect(flows('L', 'H')).toBe(1)
    })

    it('gives 0 where it does not', { meta: { steps: 3 } }, () => {
      expect(flows('H', 'M1')).toBe(0)
    })
  })

  describe('lub', () => {
    it('joins a label with itself to itself', { meta: { steps: 1 } }, () => {
      expect(lub('M2', 'M2')).toBe('M2')
    })

    it('joins L on the left to the other label', { meta: { steps: 2 } }, () => {
      expect(lub('L', 'M1')).toBe('M1')
    })

    it('joins L on the right to the other label', { meta: { steps: 3 } }, () => {
      expect(lub('M2', 'L')).toBe('M2')
    })

    it('joins the two middles to H', { meta: { steps: 3 } }, () => {
      expect(lub('M1', 'M2')).toBe('H')
    })
  })

  describe(
    'meet',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/rules.ts|meet|0|a === b',
            basis: '86f155d88e19d8fc94738e4eb80137b08e4d515bcd18f7d282acf1835767f2f0',
            reason: 'meet gives one of four labels, so its four paths share labels between them',
          },
        ],
      },
    },
    () => {
      it('meets a label with itself at itself', { meta: { steps: 1 } }, () => {
        expect(meet('M1', 'M1')).toBe('M1')
      })

      it('meets H on the left at the other label', { meta: { steps: 2 } }, () => {
        expect(meet('H', 'M2')).toBe('M2')
      })

      it('meets H on the right at the other label', { meta: { steps: 3 } }, () => {
        expect(meet('M1', 'H')).toBe('M1')
      })

      it('meets the two middles at L', { meta: { steps: 3 } }, () => {
        expect(meet('M2', 'M1')).toBe('L')
      })
    },
  )

  describe(
    'labelsBelow',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/rules.ts|labelsBelow|0|flowsTo(each, label)',
            basis: 'fa04c3d406a66e14a16d59c3e08a7b0149f9aea106bd3b18ccce86c61c544a2e',
            reason: 'labelsBelow lists labels from a four-point lattice, so labels kept and dropped by different checks give the same lists',
          },
          {
            id: 'same-result|src/rules.ts|labelsBelow|1|flowsTo(each, label)',
            basis: 'a0b8175f80861f952341252e752da84d9e15bb73b9f8fb10f0e8c25864e2920a',
            reason: 'labelsBelow lists labels from a four-point lattice, so labels kept and dropped by different checks give the same lists',
          },
        ],
      },
    },
    () => {
      it('lists L and the middle below a middle', { meta: { steps: 12 } }, () => {
        expect(labelsBelow('M2')).toEqual(['L', 'M2'])
      })

      it('lists every label below H in lattice order', { meta: { steps: 12 } }, () => {
        expect(labelsBelow('H')).toEqual(['L', 'M1', 'M2', 'H'])
      })
    },
  )

  describe(
    'applyRule',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/rules.ts|applyRule|0|a === b',
            basis: '785072e2b997ef374237a5550ba984fa8b3d319bce95b425b65cd495081c4421',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different label comparisons reach the same pair',
          },
          {
            id: 'same-result|src/rules.ts|applyRule|0|!evalCond(inputs, rule.allow)',
            basis: '5c6a021ce108cc0d6c9a28596305fef1159796da6049f5e00d4ad7c3ad8b699d',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|0|cond.kind === 'and'",
            basis: '69a254b6e8ad5c6eefb6feb132ea775fb2e7bb0ae7348274414463cc1d86b995',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: 'same-result|src/rules.ts|applyRule|0|evalCond(inputs, cond.right)',
            basis: '51843c86f05550e63c461a6f1ed0657dab8a9c67e95cbe0c3e8487b33889106a',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|0|expr.kind === 'join'",
            basis: 'e07ed19255fb0827fca90a8ad4a412d080e21a522a073592a99e6e36c9cca908',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: 'same-result|src/rules.ts|applyRule|1|!evalCond(inputs, rule.allow)',
            basis: '3dfff2da4e20c1c10dfcb0c908fed779ee8707a0acbe3dbdd964cfad76bad3e8',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|1|cond.kind === 'and'",
            basis: '428b30a7636c6f3e8ad18547c5f3098647d02cd0e067aa5350369415e60f9f2c',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|0|cond.kind === 'true'",
            basis: '80ab419f7286244903acb5589b707994942a9e39534253aa56ff8795f96ffe30',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|1|cond.kind === 'true'",
            basis: '0e2ea97a2f1efce89d34fd286e3cd21805e4066a2bd0f23a8b987a888fbd0b80',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|2|cond.kind === 'true'",
            basis: '7911e613e0c053460aa85c9d4261157c5c0e802717849e6400b90e8466b4470d',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
          {
            id: "same-result|src/rules.ts|applyRule|1|expr.kind === 'join'",
            basis: 'ca18022f8c2aea50e178890ffbdcab8d2d765b6f656affd62fdb68c1fbfdd6cf',
            reason: 'applyRule gives a few label pairs for every rule, so paths through different expressions reach the same pair',
          },
        ],
      },
    },
    () => {
      it('labels a put result L and keeps the pc label', { meta: { steps: 7 } }, () => {
        expect(applyRule(defaultTable, 'PUT', [], 'M1')).toEqual({ result: 'L', pc: 'M1' })
      })

      it('gives a noop no result label', { meta: { steps: 6 } }, () => {
        expect(applyRule(defaultTable, 'NOOP', [], 'M2')).toEqual({ result: null, pc: 'M2' })
      })

      it('raises a load pc to the pointer and frame labels', { meta: { steps: 27 } }, () => {
        expect(applyRule(defaultTable, 'LOAD', ['M1', 'M2', 'L'], 'L')).toEqual({ result: 'L', pc: 'H' })
      })

      it('allows a store whose pointer and pc flow to the frame', { meta: { steps: 28 } }, () => {
        expect(applyRule(defaultTable, 'STORE', ['L', 'M1', 'H'], 'M1')).toEqual({ result: 'H', pc: 'M1' })
      })

      it('refuses a store whose pointer is above the frame', { meta: { steps: 21 } }, () => {
        expect(applyRule(defaultTable, 'STORE', ['H', 'L', 'L'], 'L')).toBeUndefined()
      })

      it('allows an upgrade whose two checks both hold', { meta: { steps: 56 } }, () => {
        expect(applyRule(defaultTable, 'UPGRADE', ['L', 'M1', 'L', 'M1', 'L'], 'L')).toEqual({ result: 'M1', pc: 'L' })
      })

      it('refuses an upgrade whose first check holds and second fails', { meta: { steps: 49 } }, () => {
        expect(applyRule(defaultTable, 'UPGRADE', ['H', 'M1', 'L', 'M1', 'L'], 'L')).toBeUndefined()
      })

      it('refuses an upgrade whose first check fails', { meta: { steps: 23 } }, () => {
        expect(applyRule(defaultTable, 'UPGRADE', ['L', 'M1', 'H', 'M1', 'L'], 'L')).toBeUndefined()
      })

      it('names the label a rule read past', { meta: { steps: 7 } }, () => {
        expect(() => applyRule(defaultTable, 'LOAD', ['L', 'L'], 'L')).toThrow('Lab3 read past the labels its rule was given')
      })
    },
  )

  describe('defaultTable', () => {
    it('parses a move as its source label under any check', { meta: { steps: 0 } }, () => {
      expect(defaultTable.MOV).toEqual({ allow: { kind: 'true' }, result: { kind: 'lab', index: 0 }, pc: { kind: 'pc' } })
    })

    it('parses an upgrade check as two bounds joined', { meta: { steps: 0 } }, () => {
      const upgrade = defaultTable.UPGRADE.allow
      const pcPart = { kind: 'join', left: { kind: 'join', left: { kind: 'pc' }, right: { kind: 'lab', index: 4 } }, right: { kind: 'lab', index: 0 } }

      expect(upgrade).toEqual({
        kind: 'and',
        left: { kind: 'le', left: { kind: 'lab', index: 2 }, right: { kind: 'join', left: { kind: 'lab', index: 3 }, right: { kind: 'lab', index: 1 } } },
        right: { kind: 'le', left: pcPart, right: { kind: 'lab', index: 1 } },
      })
    })
  })

  describe('bugsOf', () => {
    it('derives the paper count of 38 bugs from the correct table', { meta: { steps: 311 } }, () => {
      expect(bugsOf(defaultTable)).toHaveLength(38)
    })

    it('orders the bugs by kind name, alloc first', { meta: { steps: 311 } }, () => {
      const [first] = bugsOf(defaultTable)
      if (!first) throw new Error('no bugs')

      expect([first.kind, first.index]).toEqual(['ALLOC', 0])
    })

    it('drops the first label from an alloc result in its first bug', { meta: { steps: 325 } }, () => {
      const [first] = bugsOf(defaultTable)
      if (!first) throw new Error('no bugs')

      expect(applyRule(first.table, 'ALLOC', ['H', 'L', 'L'], 'L')).toEqual({ result: 'L', pc: 'L' })
    })

    it('leaves every rule but the bug own kind as the correct table has it', { meta: { steps: 311 } }, () => {
      const changed = bugsOf(defaultTable).map(({ kind, table }) => kinds.filter((each) => each !== kind && table[each] !== defaultTable[each]))

      expect(changed.flat()).toEqual([])
    })

    it('weakens a store check by dropping the pc from its left side', { meta: { steps: 372 } }, () => {
      const store = bugsOf(defaultTable).filter(({ kind }) => kind === 'STORE')
      const labels: Label[] = ['L', 'L', 'L']
      const allowedUnderHighPc = store.map(({ table }) => applyRule(table, 'STORE', labels, 'H') !== undefined)

      expect(allowedUnderHighPc).toContain(true)
    })

    it('moves a jump label from the pc to nothing when the rule has no result', { meta: { steps: 333 } }, () => {
      const jump = bugsOf(defaultTable).filter(({ kind }) => kind === 'JUMP')
      const pcs = jump.map(({ table }) => applyRule(table, 'JUMP', ['H'], 'L')?.pc)

      expect(pcs).toEqual(['H', 'L'])
    })

    it('moves each load pc label but the pc own into the result, after dropping the result label', { meta: { steps: 395 } }, () => {
      const load = bugsOf(defaultTable).filter(({ kind }) => kind === 'LOAD')

      expect(load.map(({ table }) => applyRule(table, 'LOAD', ['H', 'M1', 'L'], 'L'))).toEqual([
        { result: 'L', pc: 'H' },
        { result: 'H', pc: 'M1' },
        { result: 'M1', pc: 'H' },
      ])
    })

    it('moves a load pointer label from the pc into the result', { meta: { steps: 393 } }, () => {
      const load = bugsOf(defaultTable).filter(({ kind }) => kind === 'LOAD')
      const results = load.map(({ table }) => applyRule(table, 'LOAD', ['H', 'L', 'L'], 'L'))

      expect(results).toContainEqual({ result: 'H', pc: 'L' })
    })
  })
})
