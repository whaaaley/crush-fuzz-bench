import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { z } from 'zod'
import { discountSeeds } from '../workload/src/discount.cases.ts'
import { type Order, discountHolds } from '../workload/src/discount.ts'
import { type Variation, ssni } from '../workload/src/indist.ts'
import { cases } from '../workload/src/holds.cases.ts'
import { bugsOf, defaultTable } from '../workload/src/rules.ts'
import type { Results, Row } from './results.ts'
import { crushFuzzOf } from './strategies/crush-fuzz.ts'
import { inProcess } from './strategies/in-process.ts'
import { discountTarget, jazzerOf, registerTarget } from './strategies/jazzer.ts'
import { type Found, type Ran, type Run, workloads } from './strategies/run.ts'
import { benchRoot, fuzzRoot, installedVersionOf, sourceHashOf, workloadVersions } from './versions.ts'

const settingsInput = z.object({
  BENCH_RUNS: z.coerce.number().int().min(1).default(5),
  BENCH_LIMIT_SECONDS: z.coerce.number().min(1).default(10),
  BENCH_STRATEGY: z.string().optional(),
  BENCH_BUGS: z.string().optional(),
  BENCH_WORKLOAD: z.enum(workloads).default('register'),
})
const settings = settingsInput.parse(process.env)
const limitMs = settings.BENCH_LIMIT_SECONDS * 1000
const resultsUrl = new URL('../results.json', import.meta.url)

const workload = settings.BENCH_WORKLOAD

// The seeds every seeded strategy starts from: the inputs the workload's tests pass to its property.
const seeds: Variation[] = cases.flatMap(({ input }) => input)

// A workload's bugs by name, and how an input fares under a bug or, at -1, under the correct code.
type Bench = { names: string[]; fails: (bug: number, input: unknown) => boolean }
const bugs = bugsOf(defaultTable)
const variationInput = z.custom<Variation>((value) => typeof value === 'object' && value !== null)
const orderInput: z.ZodType<Order> = z.object({ total: z.number(), tier: z.string(), items: z.array(z.number()) })
const benches: Record<typeof workload, Bench> = {
  register: {
    names: bugs.map(({ kind, index }) => `${kind}#${index}`),
    fails: (bug, input) => ssni(bug < 0 ? defaultTable : (bugs[bug]?.table ?? defaultTable), variationInput.parse(input)) === 'failed',
  },
  discount: {
    names: ['discount#0'],
    fails: (bug, input) => discountHolds(orderInput.parse(input), bug === 0) === 'failed',
  },
}
const bench = benches[workload]

// Each strategy is built only when chosen, since Jazzer's build and crush-fuzz's install and record are setup of their own.
// Pure random found no bug in any run and spends the whole limit on each, so it is not run and each of its rows records a miss at the limit.
const assumedZero: ReadonlySet<string> = new Set(['pure random'])

const strategies: Record<string, { build: () => Run; isSeeded: boolean }> = {
  'pure random': { build: () => inProcess(workload, 'pure random'), isSeeded: false },
  'hand-written': { build: () => inProcess(workload, 'hand-written'), isSeeded: false },
  FuzzChick: { build: () => inProcess(workload, 'FuzzChick'), isSeeded: false },
  'FuzzChick+seeds': { build: () => inProcess(workload, 'FuzzChick+seeds'), isSeeded: true },
  'Jazzer.js': { build: () => jazzerOf(workload === 'register' ? registerTarget(null) : discountTarget(null)), isSeeded: false },
  'Jazzer.js+seeds': { build: () => jazzerOf(workload === 'register' ? registerTarget(seeds) : discountTarget(discountSeeds)), isSeeded: true },
  'crush-fuzz': { build: () => crushFuzzOf(workload), isSeeded: true },
}

const workloadSeeds: unknown[] = workload === 'register' ? seeds : discountSeeds
const chosenBugs = settings.BENCH_BUGS ? settings.BENCH_BUGS.split(',').map(Number) : bench.names.map((_, index) => index)
const chosen = Object.entries(strategies).filter(([each]) => !settings.BENCH_STRATEGY || each === settings.BENCH_STRATEGY)
if (!chosen.length) throw new Error(`BENCH_STRATEGY names no strategy; choose one of ${Object.keys(strategies).join(', ')}`)

// A bug a seed already fails is found by the tests rather than a search, so every seeded strategy counts it at time zero and the chart lists it apart.
const revealed = new Set<number>()
for (const bug of chosenBugs) {
  if (bug >= bench.names.length) throw new Error(`BENCH_BUGS names ${bug}, past the ${bench.names.length} bugs`)
  if (workloadSeeds.some((seed) => bench.fails(bug, seed))) revealed.add(bug)
}

// A counterexample counts only when its search ended within the common limit, failing under its bug and not under the correct rules, so no strategy is credited for a find another check would refuse.
const checked = ({ found }: Ran, bug: number): Found => {
  if (!found || found.searchMs > limitMs) return null
  if (!bench.fails(bug, found.counterexample)) throw new Error(`a counterexample for bug ${bug} passes under it`)
  if (bench.fails(-1, found.counterexample)) throw new Error(`a counterexample for bug ${bug} fails the correct rules`)
  return found
}

const rows: Row[] = []
for (const [strategy, { build, isSeeded }] of chosen) {
  if (assumedZero.has(strategy)) {
    const searchMs = Array.from({ length: settings.BENCH_RUNS }, () => null)
    const wholeMs = Array.from({ length: settings.BENCH_RUNS }, () => limitMs)
    for (const bug of chosenBugs) rows.push({ workload, bug: bench.names[bug] ?? String(bug), strategy, revealed: false, found: 0, runs: settings.BENCH_RUNS, cappedMeanMs: null, searchMs, wholeMs })
    console.log(`${strategy.padEnd(16)} assumed to find nothing, not run`)
    continue
  }

  const run = build()
  // A counterexample on the correct rules would measure a hole in the property rather than a bug.
  if (run(-1, 1, 2000).found) throw new Error(`${strategy} failed the correct code`)
  for (const bug of chosenBugs) {
    const name = bench.names[bug] ?? String(bug)
    if (isSeeded && revealed.has(bug)) {
      const zeros = Array.from({ length: settings.BENCH_RUNS }, () => 0)
      rows.push({ workload, bug: name, strategy, revealed: true, found: settings.BENCH_RUNS, runs: settings.BENCH_RUNS, cappedMeanMs: 0, searchMs: zeros, wholeMs: zeros })
      console.log(`${strategy.padEnd(16)} ${name.padEnd(12)} revealed by a seed`)
      continue
    }
    const ran = Array.from({ length: settings.BENCH_RUNS }, (_, index) => run(bug, index + 1, limitMs))
    const searchMs = ran.map((each) => {
      const found = checked(each, bug)
      return found && Math.round(found.searchMs)
    })
    const wholeMs = ran.map((each) => Math.round(each.wholeMs))
    const count = searchMs.filter((each) => each !== null).length
    const cappedMeanMs = count ? Math.round(searchMs.reduce<number>((sum, each) => sum + (each ?? limitMs), 0) / settings.BENCH_RUNS) : null
    rows.push({ workload, bug: name, strategy, revealed: false, found: count, runs: settings.BENCH_RUNS, cappedMeanMs, searchMs, wholeMs })
    console.log(`${strategy.padEnd(16)} ${name.padEnd(12)} found ${count}/${settings.BENCH_RUNS}  capped mean ${cappedMeanMs ?? '-'} ms`)
  }
}

// What a later run must match to merge with these rows: this checkout's source and workload, crush-fuzz's source, every tool's installed version, and the runtime and machine.
const versions = {
  bench: sourceHashOf(benchRoot, ['src', 'workload']),
  'crush-fuzz': sourceHashOf(fuzzRoot, ['src']),
  ...workloadVersions,
  '@jazzer.js/core': installedVersionOf(benchRoot, '@jazzer.js/core'),
  'fast-check': installedVersionOf(benchRoot, 'fast-check'),
}
const node = process.version
const cpu = cpus()[0]?.model ?? 'unknown'
// A run of one strategy or some bugs replaces only its own rows, so strategies can run one at a time into one file.
const resultsInput: z.ZodType<Results> = z.object({ date: z.string(), node: z.string(), cpu: z.string(), versions: z.record(z.string(), z.string()), runs: z.number(), limitMs: z.number(), rows: z.array(z.any()) })
const previous = existsSync(resultsUrl) ? resultsInput.parse(JSON.parse(readFileSync(resultsUrl, 'utf8'))) : null
// A change to crush-fuzz alone touches only its own rows, so the other strategies' rows still merge.
const otherVersionsOf = (all: Record<string, string>): string => JSON.stringify({ ...all, 'crush-fuzz': '' })
const isSameShape = previous?.runs === settings.BENCH_RUNS && previous.limitMs === limitMs && previous.node === node && previous.cpu === cpu && otherVersionsOf(previous.versions) === otherVersionsOf(versions)
const isSameFuzz = previous?.versions['crush-fuzz'] === versions['crush-fuzz']
const replaced = (row: Row): boolean => rows.some((each) => each.workload === row.workload && each.bug === row.bug && each.strategy === row.strategy)
const kept = isSameShape ? previous.rows.filter((row) => !replaced(row) && (isSameFuzz || row.strategy !== 'crush-fuzz')) : []
const results: Results = { date: new Date().toISOString().slice(0, 10), node, cpu, versions, runs: settings.BENCH_RUNS, limitMs, rows: [...kept, ...rows] }
writeFileSync(resultsUrl, `${JSON.stringify(results, null, 2)}\n`)
