import { readFileSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import { cappedMeanOf } from '../src/measures.ts'
import type { Results, Row } from '../src/results.ts'

const rowInput: z.ZodType<Row> = z.object({
  workload: z.string(),
  bug: z.string(),
  strategy: z.string(),
  revealed: z.boolean(),
  found: z.number(),
  runs: z.number(),
  cappedMeanMs: z.number(),
  searchMs: z.array(z.number().nullable()),
  wholeMs: z.array(z.number()),
})

const resultsInput: z.ZodType<Results> = z.object({
  date: z.string(),
  node: z.string(),
  cpu: z.string(),
  versions: z.record(z.string(), z.string()),
  runs: z.number(),
  limitMs: z.number(),
  rows: z.array(rowInput),
})

const results = resultsInput.parse(JSON.parse(readFileSync(new URL('../results.json', import.meta.url), 'utf8')))

const labelWidth = 150
const barWidth = 480
const valueWidth = 400
const barHeight = 16
const barGap = 8
const width = labelWidth + barWidth + valueWidth

type Total = { strategy: string; found: number; runs: number; bugs: number; foundBugs: number; cappedMeanMs: number; searchMeanMs: number | null; wholeMeanMs: number | null }

// Each strategy's runs over every bug: how many found their bug, how many bugs any run found, the capped mean of search time over all its runs, a miss counting as the limit, and the mean search time over the runs that found it, and the mean whole-run time from spawn to exit over every run.
// The chart draws the register machine's bugs, the discount's one bug being a single row of its own.
const registerRows = results.rows.filter(({ workload }) => workload === 'register')
const totals: Total[] = [...Map.groupBy(registerRows, ({ strategy }) => strategy)].map(([strategy, rows]) => {
  const times = rows.flatMap(({ searchMs }) => searchMs)
  const foundTimes = times.filter((ms) => ms !== null)
  const wholeTimes = rows.flatMap(({ wholeMs }) => wholeMs)
  return {
    strategy,
    found: rows.reduce((sum, { found }) => sum + found, 0),
    runs: times.length,
    bugs: rows.length,
    foundBugs: rows.filter(({ found }) => found > 0).length,
    cappedMeanMs: cappedMeanOf(times, results.limitMs),
    searchMeanMs: foundTimes.length ? foundTimes.reduce((sum, ms) => sum + ms, 0) / foundTimes.length : null,
    wholeMeanMs: wholeTimes.length ? wholeTimes.reduce((sum, ms) => sum + ms, 0) / wholeTimes.length : null,
  }
})
totals.sort((a, b) => b.found - a.found || a.cappedMeanMs - b.cappedMeanMs)

const parts: string[] = []
let y = 44
const note = `Ranked by runs that found their bug; the capped mean counts a miss as the ${results.limitMs / 1000} s limit, so it sits beside the count; the search mean covers only runs that found it, the whole-run mean every run from spawn to exit.`
parts.push(`<text x="0" y="${y}" class="note">${note}</text>`)
y += 24
parts.push(`<text x="0" y="${y}" class="heading">Runs that found their bug, out of every bug times ${results.runs} seeds (longer is better)</text>`)
y += 12

for (const { strategy, found, runs, bugs, foundBugs, cappedMeanMs, searchMeanMs, wholeMeanMs } of totals) {
  const length = Math.max(2, (found / runs) * barWidth)
  const className = strategy === 'crush-fuzz' ? 'ours' : 'theirs'
  parts.push(`<text x="0" y="${y + barHeight - 3}" class="label">${strategy}</text>`)
  parts.push(`<rect x="${labelWidth}" y="${y}" width="${length.toFixed(1)}" height="${barHeight}" rx="3" class="${className}"/>`)
  const seconds = (ms: number | null): string => (ms === null ? '-' : `${(ms / 1000).toFixed(2)} s`)
  const value = `${found}/${runs}, ${foundBugs}/${bugs} bugs, capped ${seconds(cappedMeanMs)}; finds ${seconds(searchMeanMs)} search, ${seconds(wholeMeanMs)} whole per run`
  parts.push(`<text x="${width}" y="${y + barHeight - 3}" text-anchor="end" class="value">${value}</text>`)
  y += barHeight + barGap
}

const title = 'crush-fuzz compared with other bug finders, IFC register machine'
const subtitle = `${results.runs} seeds, ${results.limitMs / 1000} s each, ${results.date}, ${results.cpu}`
// Mid-tone colors that read on both GitHub's light and dark backgrounds.
const palette = Object.freeze({ text: '#6e7781', heading: '#8c959f', theirs: '#6e7781', ours: '#2f81f7' })
const style = [
  `.label, .value, .title, .heading, .note { font: 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  '.title { font-size: 14px; font-weight: 600 }',
  '.note { font-size: 10px }',
  '.value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px }',
  `.heading { font-weight: 600; fill: ${palette.heading} }`,
  `.theirs { fill: ${palette.theirs} }`,
  `.ours { fill: ${palette.ours} }`,
].join(' ')

const svg = [
  // Only a viewBox, with no fixed width or height, so the chart scales to fill the page it sits on.
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y + 8}" role="img" aria-label="${title}. ${subtitle}">`,
  `<style>${style}</style>`,
  `<text x="0" y="16" class="title">${title}</text>`,
  `<text x="0" y="32" class="label">${subtitle}</text>`,
  ...parts,
  '</svg>',
  '',
].join('\n')

writeFileSync(new URL('../results.svg', import.meta.url), svg)
console.log(`wrote results.svg for ${totals.length} strategies`)
