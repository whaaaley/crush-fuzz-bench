import { describe, expect, it } from 'vite-plus/test'
import { cases } from '../../workload/src/holds.cases.ts'
import type { Variation } from '../../workload/src/indist.ts'
import { bytesOf, variationOf } from './codec.ts'

const seeds: Variation[] = cases.flatMap(({ input }) => input)

describe('All Codec Tests', () => {
  describe('read', () => {
    it('reads every seed back from its bytes unchanged', () => {
      expect(seeds.map((seed) => variationOf(bytesOf(seed)))).toEqual(seeds)
    })

    it('reads empty bytes as a variation of empty states', () => {
      expect(variationOf(new Uint8Array()).a.imem).toEqual([])
    })

    it('reads every frame with the stamp of the memory it sits in', () => {
      // Arrange
      const buffers = Array.from({ length: 64 }, (_, seed) => Uint8Array.from({ length: 512 }, (_, index) => (index * 37 + seed * 101 + 11) % 256))

      // Act
      const variations = buffers.map(variationOf)

      // Assert
      const stamps = variations.flatMap(({ a, b }) => [a, b]).flatMap(({ mem }) => Object.entries(mem).flatMap(([stamp, frames]) => frames.map((frame) => [stamp, frame.stamp])))
      expect(stamps.length).toBeGreaterThan(0)
      expect(stamps.filter(([stamp, frameStamp]) => stamp !== frameStamp)).toEqual([])
    })
  })
})
