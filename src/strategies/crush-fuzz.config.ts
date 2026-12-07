import { recordProject } from '@whaaaley/crush'
import { fuzzProject } from '@whaaaley/crush-fuzz'
import { defineConfig } from 'vite-plus'

const include = ['src/**/*.test.ts']
const options = { root: import.meta.dirname, include, entries: ['src/machine.ts', 'src/rules.ts', 'src/indist.ts', 'src/holds.cases.ts', 'src/discount.ts', 'src/discount.cases.ts'] }
const targetTime = Number(process.env.BENCH_LIMIT_SECONDS)

const projectsOf = (mode: string): object[] => {
  if (mode === 'record') return [recordProject(options)]
  if (mode === 'fuzz') return [fuzzProject({ ...options, fuzz: { targetTime } })]
  return [{ test: { name: 'unit', include } }]
}

export default defineConfig(({ mode }) => ({ test: { projects: projectsOf(mode) } }))
