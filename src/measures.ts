// The mean search time over every run, a miss counting as the limit, so a strategy that never finds its bug reads as slow rather than blank.
export const cappedMeanOf = (searchMs: readonly (number | null)[], limitMs: number): number => {
  return searchMs.reduce<number>((sum, ms) => sum + (ms ?? limitMs), 0) / searchMs.length
}
