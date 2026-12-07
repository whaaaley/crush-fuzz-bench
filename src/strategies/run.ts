// What one run of a strategy against one bug found: the counterexample and the time from the start of the strategy's own budget to it, or null where it found none.
export type Found = { counterexample: unknown; searchMs: number } | null

// One run's find and its whole time from spawn to exit, which a miss has too, with the strategy's one-time setup outside it.
export type Ran = { found: Found; wholeMs: number }

// A bug by its index in its workload's bug list, or -1 for the correct code.
// The code every strategy searches: the register machine's 38 bugs, or the discount's one.
export const workloads = ['register', 'discount'] as const
export type Workload = (typeof workloads)[number]

export type Run = (bug: number, seed: number, limitMs: number) => Ran

// The seconds a spawned run may spend starting before its search, past the search limit, so a slow start is not counted as a miss.
export const startupSeconds = 30
