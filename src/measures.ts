import type { Results, Row } from './results.ts'
import type { Found, Ran } from './strategies/run.ts'

// The mean search time over every run, a miss counting as the limit, so a strategy that never finds its bug reads as slow rather than blank.
export const cappedMeanOf = (searchMs: readonly (number | null)[], limitMs: number): number => {
  return searchMs.reduce<number>((sum, ms) => sum + (ms ?? limitMs), 0) / searchMs.length
}

// Whether an input fails under a bug or, at -1, under the correct code.
export type Fails = (bug: number, input: unknown) => boolean

// A counterexample counts only when its search ended within the common limit, failing under its bug and not under the correct code, so no strategy is credited for a find another check would refuse.
export const checkedOf = ({ found }: Ran, bug: number, limitMs: number, fails: Fails): Found => {
  if (!found || found.searchMs > limitMs) return null
  if (!fails(bug, found.counterexample)) throw new Error(`a counterexample for bug ${bug} passes under it`)
  if (fails(-1, found.counterexample)) throw new Error(`a counterexample for bug ${bug} fails the correct rules`)
  return found
}

type Subject = { workload: string; bug: string; strategy: string }

// A strategy's row for one bug, from its runs and the finds of theirs that count.
export const rowOf = (subject: Subject, ran: readonly Ran[], limitMs: number, countedOf: (each: Ran) => Found): Row => {
  const searchMs = ran.map((each) => {
    const found = countedOf(each)
    return found && Math.round(found.searchMs)
  })
  const found = searchMs.filter((each) => each !== null).length
  return { ...subject, revealed: false, found, runs: ran.length, cappedMeanMs: Math.round(cappedMeanOf(searchMs, limitMs)), searchMs, wholeMs: ran.map((each) => Math.round(each.wholeMs)) }
}

// A bug a seed already fails is found by the tests rather than a search, so a seeded strategy's every run counts it at time zero.
export const revealedRowOf = (subject: Subject, runs: number): Row => {
  const zeros = Array.from({ length: runs }, () => 0)
  return { ...subject, revealed: true, found: runs, runs, cappedMeanMs: 0, searchMs: zeros, wholeMs: zeros }
}

// A change to crush-fuzz alone touches only its own rows, so the other strategies' rows still stand.
const otherVersionsOf = (versions: Record<string, string>): string => JSON.stringify({ ...versions, 'crush-fuzz': '' })

// The rows of an earlier run that still stand beside a new one: made with the same limits, machine and versions, and not run again.
export const keptRowsOf = (previous: Results | null, now: Results): Row[] => {
  if (!previous) return []
  const isSameShape = previous.runs === now.runs && previous.limitMs === now.limitMs && previous.node === now.node && previous.cpu === now.cpu && otherVersionsOf(previous.versions) === otherVersionsOf(now.versions)
  if (!isSameShape) return []
  const isSameFuzz = previous.versions['crush-fuzz'] === now.versions['crush-fuzz']
  const isRunAgain = (row: Row): boolean => now.rows.some((each) => each.workload === row.workload && each.bug === row.bug && each.strategy === row.strategy)
  return previous.rows.filter((row) => !isRunAgain(row) && (isSameFuzz || row.strategy !== 'crush-fuzz'))
}
