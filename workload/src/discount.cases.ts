import type { Order } from './discount.ts'

// The orders the property's tests pass, which every seeded strategy starts from.
export const discountSeeds: Order[] = [{ total: 101, tier: 'gold', items: [1, 2, 3, 4] }]
