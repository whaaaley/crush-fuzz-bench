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

// The sizes, spacing and colors of the charts in our Go tools, such as canon's.
const width = 720
// The bars start a little further right than canon's, past the longest name.
const barX = 124
const barMax = 506
const barHeight = 14
const rowStep = 22
// Mid-tone colors that read on both GitHub's light and dark backgrounds.
const palette = Object.freeze({ text: '#6e7781', heading: '#8c959f', ours: '#2f81f7' })

type Total = { strategy: string; found: number; runs: number; bugs: number; foundBugs: number; cappedMeanMs: number; searchMeanMs: number | null; wholeMeanMs: number | null }

// Each strategy's runs over every bug: how many found their bug, how many bugs any run found, the capped mean of search time over all its runs, a miss counting as the limit, and the mean search time over the runs that found it, and the mean whole-run time from spawn to exit over every run.
// The chart draws the register machine's bugs, the discount's one bug being a single row of its own.
// A bug a seed already fails was never searched by the seeded strategies, so it is left out for every strategy, and each run drawn is a search that ran.
const revealed = new Set(results.rows.filter((row) => row.revealed).map(({ bug }) => bug))
const registerRows = results.rows.filter(({ workload, bug }) => workload === 'register' && !revealed.has(bug))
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
// crush-fuzz stands first, as our tool does in each of our charts, and the others follow by the runs that found their bug.
totals.sort((a, b) => Number(b.strategy === 'crush-fuzz') - Number(a.strategy === 'crush-fuzz') || b.found - a.found || a.cappedMeanMs - b.cappedMeanMs)

// The chart compares every strategy over the same runs, so results of a run that chose some strategies or bugs are refused rather than drawn as the whole comparison.
const compared = ['crush-fuzz', 'hand-written', 'FuzzChick+seeds', 'FuzzChick', 'Jazzer.js+seeds', 'Jazzer.js', 'pure random']
const missing = compared.filter((name) => !totals.some(({ strategy }) => strategy === name))
const [first] = totals
if (!first || missing.length) throw new Error(`results.json has no register machine rows for ${missing.join(', ')}, so run the whole benchmark first.`)
// Each strategy's bugs by name with the runs of each, so equal counts over different bugs don't pass as the same runs.
const coveredBy = (name: string): string =>
  registerRows
    .filter(({ strategy }) => strategy === name)
    .map(({ bug, searchMs }) => `${bug} ${searchMs.length}`)
    .toSorted()
    .join()
const uneven = compared.filter((name) => coveredBy(name) !== coveredBy(first.strategy))
if (uneven.length) throw new Error(`results.json holds other runs for ${uneven.join(', ')} than for ${first.strategy}, so run the whole benchmark first.`)

const parts: string[] = []
let y = 78
parts.push(`<text x="0" y="${y}" class="section">IFC register machine, ${first.bugs} planted bugs</text>`)
y += 24
parts.push(`<text x="0" y="${y}" class="heading">Runs that found their bug, out of ${first.runs} (longer is better)</text>`)
y += 8

for (const { strategy, found } of totals) {
  parts.push(`<text x="0" y="${y + 11}" class="label">${strategy}</text>`)
  if (found > 0) parts.push(`<rect x="${barX}" y="${y}" width="${((found / first.runs) * barMax).toFixed(1)}" height="${barHeight}" rx="3" class="${strategy === 'crush-fuzz' ? 'ours' : 'theirs'}"/>`)
  parts.push(`<text x="${width}" y="${y + 11}" text-anchor="end" class="value">${found}</text>`)
  y += rowStep
}

const title = 'Crush-fuzz compared with other bug finders'
const subtitle = `${results.runs} seeds, ${results.limitMs / 1000} s each, ${results.date}, ${results.cpu}`
const ours = `crush-fuzz on crush ${results.versions['@whaaaley/crush'] ?? 'of an unknown version'}`
const theirs = `Jazzer.js ${results.versions['@jazzer.js/core'] ?? 'of an unknown version'}, FuzzChick, hand-written and pure random`
const theirsX = 18 + 7 * ours.length + 24
const style = [
  `.label, .value, .title, .heading { font: 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  '.title { font-size: 14px; font-weight: 600 }',
  '.value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px }',
  `.heading { font-weight: 600; fill: ${palette.heading} }`,
  `.section { font: 600 13px ui-sans-serif, system-ui, sans-serif; fill: ${palette.text} }`,
  `.theirs { fill: ${palette.heading}; fill-opacity: 0.6 }`,
  `.ours { fill: ${palette.ours} }`,
].join(' ')

const svg = [
  // Only a viewBox, with no fixed width or height, so the chart scales to fill the page it sits on.
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y + 10}" role="img" aria-label="${title}. ${subtitle}">`,
  `<style>${style}</style>`,
  `<text x="0" y="16" class="title">${title}</text>`,
  `<text x="${width}" y="16" text-anchor="end" class="label">${subtitle}</text>`,
  '<rect x="0" y="29" width="12" height="12" rx="2" class="ours"/>',
  `<text x="18" y="40" class="label">${ours}</text>`,
  `<rect x="${theirsX}" y="29" width="12" height="12" rx="2" class="theirs"/>`,
  `<text x="${theirsX + 18}" y="40" class="label">${theirs}</text>`,
  ...parts,
  '</svg>',
  '',
].join('\n')

writeFileSync(new URL('../results.svg', import.meta.url), svg)
console.log(`wrote results.svg for ${totals.length} strategies`)
