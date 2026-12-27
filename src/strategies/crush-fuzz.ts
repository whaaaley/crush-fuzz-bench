import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { z } from 'zod'
import { benchRoot, fuzzRoot, workloadVersions } from '../versions.ts'
import type { Run, Workload } from './run.ts'

// The spawned runs get only the shell's basics, so the workload resolves its own crush and Vitest rather than this bench's.
const runPath = String(process.env.PATH)
  .split(delimiter)
  .filter((folder) => !folder.includes('node_modules'))
  .join(delimiter)
const runEnvOf = (extra: Record<string, string>): Record<string, string> => ({ HOME: String(process.env.HOME), TMPDIR: tmpdir(), PATH: runPath, ...extra })

// Vitest's JSON report, read only for the findings the coordinator keeps in its test's meta.
const fuzzFinding = z.object({ targetMs: z.number(), input: z.string() })
const report = z.object({ testResults: z.array(z.object({ assertionResults: z.array(z.object({ meta: z.object({ fuzzFindings: z.record(z.string(), fuzzFinding).optional() }) })) })) })

// A finding's input is the property's one argument as crush encodes it, the variation or order itself.
const holdsInput = z.custom<object>((value) => typeof value === 'object' && value !== null && !Array.isArray(value) && !('$crush' in value))

// The properties file each workload's run searches: one property per bug and one for the correct code, each called by a test with every seed crush's tests pass, so crush-fuzz searches each bug as its own target from the same inputs.
const propertiesSource: Record<Workload, string> = {
  register: [
    "import { describe, it } from 'vite-plus/test'",
    "import { cases } from './holds.cases.ts'",
    "import { type Variation, type Verdict, ssni } from './indist.ts'",
    "import { bugsOf, defaultTable } from './rules.ts'",
    '',
    'const bugs = bugsOf(defaultTable)',
    'const propertyOf = (index: number) => (variation: Variation): Verdict => ssni(bugs[index]?.table ?? defaultTable, variation)',
    'export const correct = (variation: Variation): Verdict => ssni(defaultTable, variation)',
    ...Array.from({ length: 38 }, (_, index) => `export const bug${index} = propertyOf(${index})`),
    'const properties: Record<string, (variation: Variation) => Verdict> = { correct, ' + Array.from({ length: 38 }, (_, index) => `bug${index}`).join(', ') + ' }',
    '',
    "describe('properties', () => {",
    '  for (const [name, property] of Object.entries(properties)) {',
    '    for (const [index, { input: [variation] }] of cases.entries()) {',
    '      it([name, "runs seed", index].join(" "), { meta: { explores: name } }, () => {',
    '        if (variation) property(variation)',
    '      })',
    '    }',
    '  }',
    '})',
    '',
  ].join('\n'),
  discount: [
    "import { describe, it } from 'vite-plus/test'",
    "import { discountSeeds } from './discount.cases.ts'",
    "import { type Order, discountHolds } from './discount.ts'",
    "import type { Verdict } from './indist.ts'",
    '',
    'export const correct = (order: Order): Verdict => discountHolds(order, false)',
    'export const bug0 = (order: Order): Verdict => discountHolds(order, true)',
    '',
    "describe('properties', () => {",
    '  for (const [name, property] of Object.entries({ correct, bug0 })) {',
    '    for (const [index, order] of discountSeeds.entries()) {',
    '      it([name, "runs seed", index].join(" "), { meta: { explores: name } }, () => {',
    '        property(order)',
    '      })',
    '    }',
    '  }',
    '})',
    '',
  ].join('\n'),
}

const setupOf = (workload: Workload): string => {
  const root = mkdtempSync(join(tmpdir(), 'crush-fuzz-bench-'))
  // A packed tarball installs as a user's copy does, peer on the workload's one crush.
  const packed = spawnSync('pnpm', ['pack', '--pack-destination', root], { cwd: fuzzRoot, encoding: 'utf8' })
  if (packed.status !== 0) throw new Error(`pnpm pack failed: ${packed.stderr}`)
  const tarball = readdirSync(root).find((name) => name.endsWith('.tgz'))
  if (!tarball) throw new Error(`pnpm pack left no tarball in ${root}`)
  const devDependencies = { ...workloadVersions, '@whaaaley/crush-fuzz': `file:./${tarball}` }
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'crush-fuzz-bench-workload', private: true, type: 'module', devDependencies }))
  copyFileSync(join(benchRoot, 'src/strategies/crush-fuzz.config.ts'), join(root, 'vite.config.ts'))
  mkdirSync(join(root, 'src'))
  for (const name of ['machine.ts', 'rules.ts', 'indist.ts', 'holds.cases.ts', 'discount.ts', 'discount.cases.ts']) copyFileSync(join(benchRoot, 'workload/src', name), join(root, 'src', name))
  writeFileSync(join(root, 'src/properties.test.ts'), propertiesSource[workload])
  const install = spawnSync('vp', ['install', '--prefer-offline'], { cwd: root, env: runEnvOf({}), encoding: 'utf8' })
  if (install.status !== 0) throw new Error(`vp install failed in ${root}: ${install.stderr}`)
  const record = spawnSync('vp', ['test', '--run', '--mode', 'record', '--project', 'record'], { cwd: root, env: runEnvOf({ BENCH_LIMIT_SECONDS: '0' }), encoding: 'utf8' })
  if (record.status !== 0) throw new Error(`crush record failed in ${root}: ${record.stdout}${record.stderr}`)
  return root
}

type Find = { counterexample: object; searchMs: number }

// crush-fuzz as a user runs it: the workload installed and recorded once, then one fuzz run per random seed over every property, each property searched for the per-target time the config sets, so Vitest starts once per random seed rather than once per bug.
export const crushFuzzOf = (workload: Workload): Run => {
  const root = setupOf(workload)
  const runs = new Map<string, Map<string, Find>>()
  const oneShotOf = (seed: number, limitMs: number): Map<string, Find> => {
    const output = join(root, `report-${seed}-${limitMs}.json`)
    const args = ['test', 'related', 'src/properties.test.ts', '--run', '--mode', 'fuzz', '--project', 'fuzz', '--sequence.seed', String(seed), '--reporter', 'json', '--outputFile', output]
    const run = spawnSync('vp', args, { cwd: root, env: runEnvOf({ BENCH_LIMIT_SECONDS: String(Math.ceil(limitMs / 1000)) }), encoding: 'utf8' })
    if (run.error) throw run.error
    if (run.status !== 0) throw new Error(`crush-fuzz failed for seed ${seed}: ${run.stdout}${run.stderr}`)
    const findings = report.parse(JSON.parse(readFileSync(output, 'utf8'))).testResults.flatMap(({ assertionResults }) => assertionResults.flatMap(({ meta }) => Object.entries(meta.fuzzFindings ?? {})))
    const finds = new Map<string, Find>()
    for (const [key, { targetMs, input }] of findings) {
      const name = key.match(/"(\w+)"\]$/)?.[1]
      if (!name) continue
      // crush keeps no copy of an input it cannot clone, so a find without one cannot be checked and counts as a miss.
      const { data: counterexample, error } = holdsInput.safeParse(JSON.parse(input))
      if (error) {
        console.log(`crush-fuzz found ${name} with seed ${seed} on an input crush could not keep, counted as a miss`)
        continue
      }
      finds.set(name, { counterexample, searchMs: targetMs })
    }
    return finds
  }
  return (bug, seed, limitMs) => {
    const runKey = `${seed}:${limitMs}`
    const finds = runs.get(runKey) ?? oneShotOf(seed, limitMs)
    runs.set(runKey, finds)
    const find = finds.get(bug < 0 ? 'correct' : `bug${bug}`)
    // The run's one Vitest start is shared by every bug, so a run's whole time is its target's own search.
    return { found: find ?? null, wholeMs: find?.searchMs ?? limitMs }
  }
}
