import { describe, expect, it } from 'vite-plus/test'
import { indist, ssni, type Variation, wellFormed } from '../../workload/src/indist.ts'
import { defaultTable } from '../../workload/src/rules.ts'
import { randomFor } from '../strategies/derived.ts'
import { handVariation } from './generation.ts'

const drawn: Variation[] = Array.from({ length: 1000 }, (_, seed) => handVariation(randomFor(seed)))

describe('All Generation Tests', () => {
  it('draws only well formed pairs their observer cannot tell apart', () => {
    expect(drawn.filter(({ obs, a, b }) => !indist(obs, a, b) || !wellFormed(a) || !wellFormed(b))).toEqual([])
  })

  it('draws pairs that differ for every observer but the one that sees everything', () => {
    const differing = drawn.filter(({ a, b }) => JSON.stringify(a) !== JSON.stringify(b))
    expect(new Set(differing.map(({ obs }) => obs))).toEqual(new Set(['L', 'M1', 'M2']))
  })

  it('draws no pair that fails the correct rules, and pairs that pass them', () => {
    expect(new Set(drawn.map((variation) => ssni(defaultTable, variation)))).toEqual(new Set(['passed', 'discarded']))
  })

  it('fills the code of both states with one instruction', () => {
    expect(drawn.filter(({ a, b }) => new Set([...a.imem, ...b.imem].map((each) => JSON.stringify(each))).size !== 1)).toEqual([])
  })

  it('draws the same pair from the same seed', () => {
    expect(handVariation(randomFor(7))).toEqual(drawn[7])
  })
})
