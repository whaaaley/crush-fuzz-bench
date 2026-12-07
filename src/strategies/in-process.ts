import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { startupSeconds, type Run, type Workload } from './run.ts'

const child = new URL('./in-process.child.ts', import.meta.url).pathname
const foundInput = z.object({ counterexample: z.unknown(), searchMs: z.number() })

// A strategy written in TypeScript runs in a fresh Node process per run, under the same spawn-to-exit limit as the spawned tools, so each pays its own startup inside the limit.
export const inProcess = (workload: Workload, name: string): Run => {
  return (bug, seed, limitMs) => {
    const foundPath = join(mkdtempSync(join(tmpdir(), 'crush-fuzz-bench-run-')), 'found.json')
    const start = performance.now()
    const run = spawnSync('timeout', ['-s', 'KILL', String(limitMs / 1000 + startupSeconds), process.execPath, child, workload, name, String(bug), String(seed), String(limitMs), foundPath], { encoding: 'utf8' })
    const wholeMs = performance.now() - start
    // GNU timeout kills the run's whole process group once its startup allowance past the limit runs out, itself included, and a run it killed is a miss, whatever it wrote before the kill.
    if (run.signal === 'SIGKILL') return { found: null, wholeMs }
    if (run.error) throw run.error
    if (run.status !== 0) throw new Error(`${name} failed for bug ${bug}, seed ${seed}: ${run.stdout}${run.stderr}`)
    if (!existsSync(foundPath)) return { found: null, wholeMs }
    return { found: foundInput.parse(JSON.parse(readFileSync(foundPath, 'utf8'))), wholeMs }
  }
}
