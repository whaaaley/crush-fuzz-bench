import { describe, expect, it } from 'vite-plus/test'
import { cappedMeanOf } from './measures.ts'

describe('All Measures Tests', () => {
  describe('cappedMeanOf', () => {
    it('counts every miss as the limit, so runs that all miss read as the limit', () => {
      expect(cappedMeanOf([null, null], 5000)).toBe(5000)
    })

    it('averages finds with misses counted as the limit', () => {
      expect(cappedMeanOf([1000, null], 5000)).toBe(3000)
    })

    it('averages finds alone when every run found its bug', () => {
      expect(cappedMeanOf([1000, 3000], 5000)).toBe(2000)
    })
  })
})
