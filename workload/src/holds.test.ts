import { describe, expect, it } from 'vite-plus/test'
import { cases } from './holds.cases.ts'
import { type Variation, type Verdict, ssni } from './indist.ts'
import { bugsOf, defaultTable } from './rules.ts'

// The bench names the bug by its index in `bugsOf(defaultTable)`, or none for the correct rules.
const bug = process.env.BENCH_BUG
const table = bug ? (bugsOf(defaultTable)[Number(bug)]?.table ?? defaultTable) : defaultTable

export const holds = (variation: Variation): Verdict => ssni(table, variation)

describe('All Noninterference Tests', () => {
  describe('holds', () => {
    for (const { when, input, output, steps, keeps } of cases) {
      it(`gives ${output} when ${when}`, { meta: { explores: 'holds', steps, keeps } }, () => {
        // Arrange
        const [variation] = input
        if (!variation) throw new Error(`no input for ${when}`)

        // Act & Assert
        expect(holds(variation)).toBe(output)
      })
    }
  })
})
