import { type Order, discountHolds } from '../../workload/src/discount.ts'
import { taken } from '../../workload/src/machine.ts'
import type { Random } from '../register/generation.ts'
import { randomFor } from './derived.ts'

export type OrderFound = { tests: number; ms: number; input: Order } | undefined
export type OrderStrategy = (isPlanted: boolean, seed: number, limitMs: number) => OrderFound

const searchOrders = (isPlanted: boolean, limitMs: number, next: () => Order, kept?: (order: Order) => void): OrderFound => {
  const start = performance.now()
  for (let tests = 1; ; tests++) {
    if (tests % 256 === 0 && performance.now() - start > limitMs) return undefined
    const order = next()
    taken.length = 0
    if (discountHolds(order, isPlanted) === 'failed') return { tests, ms: performance.now() - start, input: order }
    kept?.(order)
  }
}

// The values a library derives from the type alone, as the spike's plain arbitraries: any total up to 1000, a short string of letters, a short list of numbers.
const letters = 'abcdefghijklmnopqrstuvwxyz'.split('')
const plainTier = (r: Random): string => Array.from({ length: r.int(0, 8) }, () => r.pick(letters)).join('')
const plainItems = (r: Random): number[] => Array.from({ length: r.int(0, 10) }, () => r.int(-100, 100))
const plainOrder = (r: Random): Order => ({ total: r.int(0, 1000), tier: plainTier(r), items: plainItems(r) })

export const pureRandomOrders: OrderStrategy = (isPlanted, seed, limitMs) => {
  const r = randomFor(seed)
  return searchOrders(isPlanted, limitMs, () => plainOrder(r))
}

// The spike's boundary values, written by hand from the decisions: each comparison's constant and its neighbours, and each compared string, half the time.
const handOrder = (r: Random): Order => ({
  total: r.int(0, 1) ? r.pick([99, 100, 101]) : r.int(0, 1000),
  tier: r.int(0, 1) ? r.pick(['gold', 'silver']) : plainTier(r),
  items: r.int(0, 1) ? Array.from({ length: r.int(3, 4) }, () => r.int(-100, 100)) : plainItems(r),
})

export const handWrittenOrders: OrderStrategy = (isPlanted, seed, limitMs) => {
  const r = randomFor(seed)
  return searchOrders(isPlanted, limitMs, () => handOrder(r))
}

// FuzzChick's loop over orders: an order stays when its run takes a decision side no earlier order took, and each next order mutates a kept one field by field.
const mutateOrder = (r: Random, order: Order): Order => {
  const choice = r.int(0, 3)
  if (choice === 0) return { ...order, total: r.int(0, 1) ? order.total + r.int(-10, 10) : r.int(0, 1000) }
  if (choice === 1) return { ...order, tier: plainTier(r) }
  if (choice === 2) return { ...order, items: [...order.items, r.int(-100, 100)] }
  return { ...order, items: order.items.slice(1) }
}

export const fuzzChickOrdersOf = (seeds: Order[]): OrderStrategy => {
  return (isPlanted, seed, limitMs) => {
    const r = randomFor(seed)
    const queue = [...seeds]
    const seen = new Set<string>()
    const keep = (order: Order): void => {
      const fresh = taken.filter((key) => !seen.has(key))
      for (const key of fresh) seen.add(key)
      if (fresh.length) queue.push(order)
    }
    const next = (): Order => {
      const parent = queue.length && r.int(0, 9) > 0 ? r.pick(queue) : undefined
      if (!parent) return plainOrder(r)
      let order = parent
      for (let stacked = r.int(1, 4); stacked > 0; stacked--) order = mutateOrder(r, order)
      return order
    }

    return searchOrders(isPlanted, limitMs, next, keep)
  }
}
