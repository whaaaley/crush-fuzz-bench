import { judgeProject, questionsProject, recordProject } from '@whaaaley/crush'
import { defineConfig } from 'vite-plus'

const include = ['src/**/*.test.ts']
// The bench imports the machine, its rules, the property and the cases from outside the workload.
const options = { root: import.meta.dirname, include, entries: ['src/machine.ts', 'src/rules.ts', 'src/indist.ts', 'src/holds.cases.ts', 'src/discount.ts', 'src/discount.cases.ts'] }
// A plain `vp test` runs the workload's tests, and each crush command's mode runs its own project.
const projectsOf = (mode: string): object[] => {
  if (mode === 'record') return [recordProject(options)]
  if (mode === 'judge') return [judgeProject(options)]
  if (mode === 'redundant') return [judgeProject({ ...options, redundant: true })]
  if (mode === 'questions') return [questionsProject(options)]
  return [{ test: { name: 'unit', include } }]
}

export default defineConfig(({ mode }) => ({ test: { projects: projectsOf(mode) } }))
