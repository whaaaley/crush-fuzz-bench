// The one-decision-chain target of temper-proofs' explore spike, a discount in percent behind four nested decisions.

import type { Verdict } from './indist.ts'
import { take, taken } from './machine.ts'

export type Order = { total: number; tier: string; items: number[] }

// The planted bug gives a gold order of exactly 100 with more than three items 21, one past the 20 every other order stays within.
export const discountOf = (order: Order, isPlanted: boolean): number => {
  if (take('gold', order.tier === 'gold')) {
    if (take('hundred', order.total >= 100)) {
      if (take('many', order.items.length > 3)) {
        if (take('edge', isPlanted && order.total === 100)) return 21
        return 20
      }
      return 10
    }
    return 5
  }
  if (take('silver', order.tier === 'silver')) return 2
  return 0
}

// The property: no discount passes 20.
export const discountHolds = (order: Order, isPlanted: boolean): Verdict => {
  // Each check records only its own decisions, so a search calling it in one process does not grow the list without bound.
  taken.length = 0
  return discountOf(order, isPlanted) <= 20 ? 'passed' : 'failed'
}
