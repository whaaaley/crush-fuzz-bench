import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import { discountSeeds } from '../../workload/src/discount.cases.ts'
import { cases } from '../../workload/src/holds.cases.ts'
import { bugsOf, defaultTable } from '../../workload/src/rules.ts'
import type { Strategy } from './derived.ts'
import { type OrderStrategy, fuzzChickOrdersOf, handWrittenOrders, pureRandomOrders } from './discount.ts'
import { fuzzChickOf } from './fuzzchick.ts'
import { handWritten } from './hand-written.ts'
import { pureRandom } from './pure-random.ts'
import { workloads } from './run.ts'

const strategies: Record<string, Strategy> = {
  'pure random': pureRandom,
  'hand-written': handWritten,
  FuzzChick: fuzzChickOf([]),
  'FuzzChick+seeds': fuzzChickOf(cases.flatMap(({ input }) => input)),
}

const orderStrategies: Record<string, OrderStrategy> = {
  'pure random': pureRandomOrders,
  'hand-written': handWrittenOrders,
  FuzzChick: fuzzChickOrdersOf([]),
  'FuzzChick+seeds': fuzzChickOrdersOf(discountSeeds),
}

const argsInput = z.tuple([z.enum(workloads), z.string(), z.coerce.number().int(), z.coerce.number().int(), z.coerce.number(), z.string()])
const [workload, name, bug, seed, limitMs, foundPath] = argsInput.parse(process.argv.slice(2))

const runRegister = (): { input: unknown; ms: number } | undefined => {
  const strategy = strategies[name]
  if (!strategy) throw new Error(`no in-process strategy named ${name}`)
  const table = bug < 0 ? defaultTable : bugsOf(defaultTable)[bug]?.table
  if (!table) throw new Error(`no bug at index ${bug}`)
  return strategy(table, seed, limitMs)
}

const runDiscount = (): { input: unknown; ms: number } | undefined => {
  const strategy = orderStrategies[name]
  if (!strategy) throw new Error(`no in-process strategy named ${name}`)
  return strategy(bug === 0, seed, limitMs)
}

const found = workload === 'register' ? runRegister() : runDiscount()
if (found) writeFileSync(foundPath, JSON.stringify({ counterexample: found.input, searchMs: found.ms }))
