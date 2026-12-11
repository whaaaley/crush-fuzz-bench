import { describe, expect, it } from 'vite-plus/test'
import { type Order, discountHolds, discountOf } from './discount.ts'
import { discountSeeds } from './discount.cases.ts'
import { taken } from './machine.ts'

// The bench names the planted bug as 0, or none for the correct discount.
const isPlanted = process.env.BENCH_BUG === '0'

export const holdsDiscount = (order: Order): 'passed' | 'failed' => discountHolds(order, isPlanted)

describe('All Discount Tests', () => {
  describe(
    'discountOf',
    {
      meta: {
        justifies: [
          {
            id: 'same-result|src/discount.ts|discountOf|0|order.total === 100',
            basis: '2a94f0970c5ae002bd88f65a42897f5abe24f370d726697c26301fb8cf8efdec',
            reason: 'discountOf gives 20 on both sides unless the bench plants its bug, the one difference the workload exists to hide',
          },
        ],
      },
    },
    () => {
      it('gives 20 to a gold order of 100 with four items', { meta: { steps: 5 } }, () => {
        expect(discountOf({ total: 100, tier: 'gold', items: [1, 2, 3, 4] }, false)).toBe(20)
      })

      it('gives 21 to that order when the bug is planted', { meta: { steps: 5 } }, () => {
        expect(discountOf({ total: 100, tier: 'gold', items: [1, 2, 3, 4] }, true)).toBe(21)
      })

      it('names each decision a gold order takes', { meta: { steps: 5 } }, () => {
        // Arrange
        taken.length = 0

        // Act
        discountOf({ total: 100, tier: 'gold', items: [1, 2, 3, 4] }, true)

        // Assert
        expect(taken).toEqual(['gold:true', 'hundred:true', 'many:true', 'edge:true'])
      })

      it('names each decision a silver order takes', { meta: { steps: 2 } }, () => {
        // Arrange
        taken.length = 0

        // Act
        discountOf({ total: 1, tier: 'silver', items: [] }, true)

        // Assert
        expect(taken).toEqual(['gold:false', 'silver:true'])
      })

      it('gives 20 to a planted gold order past 100 with four items', { meta: { steps: 5 } }, () => {
        expect(discountOf({ total: 101, tier: 'gold', items: [1, 2, 3, 4] }, true)).toBe(20)
      })

      it('gives 10 to a gold order of 100 with three items', { meta: { steps: 3 } }, () => {
        expect(discountOf({ total: 100, tier: 'gold', items: [1, 2, 3] }, true)).toBe(10)
      })

      it('gives 5 to a gold order of 99', { meta: { steps: 2 } }, () => {
        expect(discountOf({ total: 99, tier: 'gold', items: [1, 2, 3, 4] }, true)).toBe(5)
      })

      it('gives 2 to a silver order', { meta: { steps: 2 } }, () => {
        expect(discountOf({ total: 100, tier: 'silver', items: [] }, true)).toBe(2)
      })

      it('gives 0 to any other tier', { meta: { steps: 2 } }, () => {
        expect(discountOf({ total: 100, tier: 'bronze', items: [] }, true)).toBe(0)
      })
    },
  )

  describe('holdsDiscount', () => {
    for (const order of discountSeeds) {
      it(`passes a ${order.tier} order of ${order.total}`, { meta: { explores: 'holdsDiscount', steps: 6 } }, () => {
        expect(holdsDiscount(order)).toBe('passed')
      })
    }
  })

  describe('discountHolds', () => {
    it('passes a discount of 0', { meta: { steps: 3 } }, () => {
      expect(discountHolds({ total: 1, tier: 'bronze', items: [] }, true)).toBe('passed')
    })

    it('fails a discount past 20', { meta: { steps: 6 } }, () => {
      expect(discountHolds({ total: 100, tier: 'gold', items: [1, 2, 3, 4] }, true)).toBe('failed')
    })

    it('records only its own decisions, dropping those of an earlier check', { meta: { steps: 3 } }, () => {
      taken.push('earlier check:true')
      discountHolds({ total: 1, tier: 'bronze', items: [] }, true)

      expect(taken).not.toContain('earlier check:true')
    })
  })
})
