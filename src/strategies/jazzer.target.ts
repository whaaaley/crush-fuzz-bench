import { writeFileSync } from 'node:fs'
import { ssni } from '../../workload/src/indist.ts'
import { bugsOf, defaultTable } from '../../workload/src/rules.ts'
import { variationOf } from './codec.ts'

const bug = process.env.BENCH_BUG
const table = bug ? (bugsOf(defaultTable)[Number(bug)]?.table ?? defaultTable) : defaultTable
const foundPath = process.env.BENCH_FOUND

// The first input marks the start of the search, so Jazzer's own process start and its crash report stay out of the search time.
let startedAt: number | null = null

// Jazzer.js calls this with each input it makes, and a throw is the crash it reports, after the input and its time are written for the bench to check.
export const fuzz = (data: Buffer): void => {
  startedAt ??= Date.now()
  if (ssni(table, variationOf(data)) !== 'failed') return
  if (foundPath) writeFileSync(foundPath, JSON.stringify({ searchMs: Date.now() - startedAt, bytes: data.toString('base64') }))
  throw new Error('counterexample to noninterference')
}
