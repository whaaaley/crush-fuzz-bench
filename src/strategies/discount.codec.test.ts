import { describe, expect, it } from 'vite-plus/test'
import { discountSeeds } from '../../workload/src/discount.cases.ts'
import { bytesOfOrder, orderOf } from './discount.codec.ts'

describe('All Discount Codec Tests', () => {
  it('reads every seed back from its bytes unchanged', () => {
    expect(discountSeeds.map((order) => orderOf(bytesOfOrder(order)))).toEqual(discountSeeds)
  })

  it.each([
    { total: 0, tier: '', items: [] },
    { total: 65_535, tier: 'silver', items: [-128, -1, 0, 127] },
    { total: 256, tier: 'a'.repeat(16), items: Array.from({ length: 16 }, (_, item) => item) },
  ])('reads the order $total, $tier, $items back from its bytes unchanged', (order) => {
    expect(orderOf(bytesOfOrder(order))).toEqual(order)
  })

  it('reads bytes past the end as zero, so any bytes give an order', () => {
    expect(orderOf(new Uint8Array())).toEqual({ total: 0, tier: '', items: [] })
    expect(orderOf(Uint8Array.from([1, 2, 2, 65]))).toEqual({ total: 258, tier: 'A\0', items: [] })
  })
})
