import type { Order } from '../../workload/src/discount.ts'

// Jazzer.js hands its target bytes, so an order is read from them as its total in two bytes, its tier as a length then its characters, and its items as a length then one signed byte each.
// Every read takes a byte past the end as zero, so any bytes decode to some order.

const listLimit = 16

export const orderOf = (bytes: Uint8Array): Order => {
  let offset = 0
  const byte = (): number => bytes[offset++] ?? 0
  const total = (byte() << 8) | byte()
  const tier = String.fromCharCode(...Array.from({ length: byte() % (listLimit + 1) }, byte))
  const items = Array.from({ length: byte() % (listLimit + 1) }, () => (byte() << 24) >> 24)
  return { total, tier, items }
}

// The writer mirrors each read above in the same order.
export const bytesOfOrder = ({ total, tier, items }: Order): Uint8Array => Uint8Array.from([total >> 8, total & 0xff, tier.length, ...tier.split('').map((each) => each.charCodeAt(0)), items.length, ...items.map((each) => each & 0xff)])
