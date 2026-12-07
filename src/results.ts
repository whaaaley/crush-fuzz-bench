// One strategy's runs against one bug: each run's search time to its counterexample, or null where it found none within the limit, and each run's whole time from spawn to exit, a miss included.
export type Row = { workload: string; bug: string; strategy: string; revealed: boolean; found: number; runs: number; cappedMeanMs: number | null; searchMs: (number | null)[]; wholeMs: number[] }

// The tools and sources a run measured, so a later run can tell whether its rows compare.
export type Results = { date: string; node: string; cpu: string; versions: Record<string, string>; runs: number; limitMs: number; rows: Row[] }
