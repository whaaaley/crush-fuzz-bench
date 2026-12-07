import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import type { Order } from '../../workload/src/discount.ts'
import type { Variation } from '../../workload/src/indist.ts'
import { bytesOf, variationOf } from './codec.ts'
import { bytesOfOrder, orderOf } from './discount.codec.ts'
import { startupSeconds, type Run } from './run.ts'

// Each workload's modules, its codec and its target, which Jazzer.js loads as `<name>.js` from one flat folder.
const workloadSources = (names: string[]): [string, URL][] => names.map((name) => [name, new URL(`../../workload/src/${name}.ts`, import.meta.url)])
const strategySources = (names: string[]): [string, URL][] => names.map((name) => [name, new URL(`./${name}.ts`, import.meta.url)])
const registerSources = [...workloadSources(['machine', 'rules', 'indist']), ...strategySources(['codec', 'jazzer.target'])]
const discountSources = [...workloadSources(['machine', 'rules', 'discount']), ...strategySources(['discount.codec', 'discount.target'])]

// Jazzer.js instruments only the JavaScript its own loader sees, so the machine, codec and target are stripped of their types into plain modules in one flat folder of their own.
const buildOf = (sources: [string, URL][]): string => {
  const build = mkdtempSync(join(tmpdir(), 'crush-fuzz-bench-jazzer-'))
  for (const [name, url] of sources) writeFileSync(join(build, `${name}.js`), stripTypeScriptTypes(readFileSync(url, 'utf8').replaceAll("'../../workload/src/", "'./").replaceAll(".ts'", ".js'")))
  writeFileSync(join(build, 'package.json'), '{ "type": "module" }\n')
  return build
}

const seedCorpusOf = (seeds: Uint8Array[]): string => {
  const corpus = mkdtempSync(join(tmpdir(), 'crush-fuzz-bench-seeds-'))
  for (const [index, seed] of seeds.entries()) writeFileSync(join(corpus, `seed-${index}`), seed)
  return corpus
}

// A workload's target and the codec between its inputs and Jazzer's bytes.
type Target = { sources: [string, URL][]; target: string; seeds: Uint8Array[] | null; inputOf: (bytes: Uint8Array) => unknown }

export const registerTarget = (seeds: Variation[] | null): Target => ({ sources: registerSources, target: 'jazzer.target', seeds: seeds && seeds.map(bytesOf), inputOf: variationOf })
export const discountTarget = (seeds: Order[] | null): Target => ({ sources: discountSources, target: 'discount.target', seeds: seeds && seeds.map(bytesOfOrder), inputOf: orderOf })

const foundInput = z.object({ searchMs: z.number(), bytes: z.string() })

// Jazzer.js through libFuzzer, from an empty corpus or from the seeds the crush-fuzz workload records; libFuzzer exits 0 when its time runs out and nonzero on a crash, so any other end is a failure of the run rather than a miss.
export const jazzerOf = ({ sources, target, seeds, inputOf }: Target): Run => {
  const build = buildOf(sources)
  const seedCorpus = seeds && seedCorpusOf(seeds)
  return (bug, seed, limitMs) => {
    const corpus = mkdtempSync(join(tmpdir(), 'crush-fuzz-bench-corpus-'))
    const foundPath = join(corpus, 'found.json')
    const dirs = seedCorpus ? [corpus, seedCorpus] : [corpus]
    const args = [target, ...dirs, '--sync', '-i', build, '--', `-seed=${seed}`, `-max_total_time=${Math.ceil(limitMs / 1000)}`, `-artifact_prefix=${corpus}/`]
    const env = { ...process.env, BENCH_BUG: bug < 0 ? '' : String(bug), BENCH_FOUND: foundPath }
    const start = performance.now()
    const run = spawnSync('timeout', ['-s', 'KILL', String(limitMs / 1000 + startupSeconds), 'jazzer', ...args], { cwd: build, env, encoding: 'utf8' })
    const wholeMs = performance.now() - start
    // GNU timeout kills the run's whole process group once its startup allowance past the limit runs out, itself included, and a run it killed is a miss, whatever it wrote before the kill.
    if (run.signal === 'SIGKILL') return { found: null, wholeMs }
    if (run.error) throw run.error
    if (!existsSync(foundPath)) {
      if (run.status !== 0) throw new Error(`Jazzer.js failed for bug ${bug}, seed ${seed}: ${run.stdout}${run.stderr}`)
      return { found: null, wholeMs }
    }
    const { searchMs, bytes } = foundInput.parse(JSON.parse(readFileSync(foundPath, 'utf8')))
    return { found: { counterexample: inputOf(Buffer.from(bytes, 'base64')), searchMs }, wholeMs }
  }
}
