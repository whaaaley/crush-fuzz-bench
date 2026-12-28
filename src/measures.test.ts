import { describe, expect, it } from 'vite-plus/test'
import { cappedMeanOf, checkedOf, type Fails, keptRowsOf, revealedRowOf, rowOf } from './measures.ts'
import type { Results, Row } from './results.ts'
import type { Ran } from './strategies/run.ts'

const limitMs = 5000
const subject = { workload: 'register', bug: 'load#1', strategy: 'crush-fuzz' }
const ranTo = (searchMs: number | null, wholeMs = 6000): Ran => ({ found: searchMs === null ? null : { counterexample: 'input', searchMs }, wholeMs })
// Fails under each bug named, -1 being the correct code.
const failsUnder = (...bugs: number[]): Fails => {
  return (bug) => bugs.includes(bug)
}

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

  describe('checkedOf', () => {
    it('counts a find made within the limit, and one made just at it', () => {
      expect(checkedOf(ranTo(10), 1, limitMs, failsUnder(1))).toEqual({ counterexample: 'input', searchMs: 10 })
      expect(checkedOf(ranTo(limitMs), 1, limitMs, failsUnder(1))?.searchMs).toBe(limitMs)
    })

    it('counts no find made past the limit, and none where nothing was found', () => {
      expect(checkedOf(ranTo(limitMs + 1), 1, limitMs, failsUnder(1))).toBeNull()
      expect(checkedOf(ranTo(null), 1, limitMs, failsUnder(1))).toBeNull()
    })

    it('refuses a find that passes under its bug', () => {
      expect(() => checkedOf(ranTo(10), 1, limitMs, failsUnder(2))).toThrow('a counterexample for bug 1 passes under it')
    })

    it('refuses a find that fails the correct rules', () => {
      expect(() => checkedOf(ranTo(10), 1, limitMs, failsUnder(1, -1))).toThrow('a counterexample for bug 1 fails the correct rules')
    })

    it('checks the counterexample itself, under its bug and under the correct rules', () => {
      const asked: [number, unknown][] = []
      const fails: Fails = (bug, input) => {
        asked.push([bug, input])
        return bug === 1
      }
      checkedOf(ranTo(10), 1, limitMs, fails)
      expect(asked).toEqual([
        [1, 'input'],
        [-1, 'input'],
      ])
    })
  })

  describe('rowOf', () => {
    it('counts the finds that count, and times every run', () => {
      const row = rowOf(subject, [ranTo(999.6, 1500.4), ranTo(null), ranTo(limitMs + 1)], limitMs, (each) => checkedOf(each, 1, limitMs, failsUnder(1)))
      expect(row).toEqual({ ...subject, revealed: false, found: 1, runs: 3, cappedMeanMs: 3667, searchMs: [1000, null, null], wholeMs: [1500, 6000, 6000] })
    })
  })

  describe('revealedRowOf', () => {
    it('counts every run at time zero', () => {
      expect(revealedRowOf(subject, 2)).toEqual({ ...subject, revealed: true, found: 2, runs: 2, cappedMeanMs: 0, searchMs: [0, 0], wholeMs: [0, 0] })
    })
  })

  describe('keptRowsOf', () => {
    const fuzz: Row = revealedRowOf(subject, 5)
    const jazzer: Row = { ...fuzz, strategy: 'Jazzer.js' }
    const before: Results = { date: '2026-12-11', node: 'v26', cpu: 'M2', versions: { bench: 'a', 'crush-fuzz': 'b' }, runs: 5, limitMs, rows: [fuzz, jazzer] }

    it('keeps nothing without an earlier run', () => {
      expect(keptRowsOf(null, before)).toEqual([])
    })

    it('keeps the rows not run again', () => {
      expect(keptRowsOf(before, { ...before, rows: [fuzz] })).toEqual([jazzer])
      const otherBug: Row = { ...fuzz, bug: 'load#2' }
      const otherWorkload: Row = { ...jazzer, workload: 'discount' }
      expect(keptRowsOf(before, { ...before, rows: [otherBug, otherWorkload] })).toEqual([fuzz, jazzer])
    })

    it("drops crush-fuzz's rows when only crush-fuzz changed", () => {
      expect(keptRowsOf(before, { ...before, versions: { bench: 'a', 'crush-fuzz': 'c' }, rows: [] })).toEqual([jazzer])
    })

    it.each([{ runs: 1 }, { limitMs: 1 }, { node: 'v27' }, { cpu: 'M4' }, { versions: { bench: 'c', 'crush-fuzz': 'b' } }])('keeps nothing once a run differs in %o', (changed) => {
      expect(keptRowsOf(before, { ...before, ...changed, rows: [] })).toEqual([])
    })
  })
})
