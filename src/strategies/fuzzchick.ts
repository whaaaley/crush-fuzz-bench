import { type State, blocksBelow, frameAt, taken } from '../../workload/src/machine.ts'
import type { Random } from '../register/generation.ts'
import type { Variation } from '../../workload/src/indist.ts'
import { labels } from '../../workload/src/rules.ts'
import { type Strategy, derivedAtom, derivedInstr, derivedState, randomFor, search } from './derived.ts'

// The kept inputs of a coverage-guided search: an input stays when its run takes a decision side, at a hit count bucket, that no earlier input did.
const corpus = (): { queue: Variation[]; keep: (variation: Variation) => void } => {
  const queue: Variation[] = []
  const seen = new Set<string>()
  const keep = (variation: Variation): void => {
    let isNew = false
    const counts = new Map<string, number>()
    for (const key of taken) counts.set(key, (counts.get(key) ?? 0) + 1)
    for (const [key, count] of counts) {
      const bucket = `${key}:${Math.min(8, Math.ceil(Math.log2(count + 1)))}`
      if (seen.has(bucket)) continue
      seen.add(bucket)
      isNew = true
    }
    if (isNew) queue.push(variation)
  }
  return { queue, keep }
}

// FuzzChick's type-directed mutators over a state: one atom, instruction, pc or stack frame redrawn or nudged.
const mutateState = (r: Random, s: State): State => {
  const choice = r.int(0, 5)
  if (choice === 0 && s.imem.length) {
    const imem = s.imem.slice()
    imem[r.int(0, imem.length - 1)] = derivedInstr(r)
    return { ...s, imem }
  }
  if (choice === 1) {
    const regs = s.regs.slice()
    const at = r.int(0, regs.length - 1)
    const atom = regs[at]
    regs[at] = atom && r.int(0, 1) ? { ...atom, label: r.pick(labels) } : derivedAtom(r)
    return { ...s, regs }
  }
  if (choice === 2) return { ...s, pc: { addr: r.int(0, Math.max(0, s.imem.length - 1)), label: r.pick(labels) } }
  if (choice === 3) {
    const blocks = blocksBelow('H', s.mem)
    if (!blocks.length) return s
    const block = r.pick(blocks)
    const frame = frameAt(s.mem, block)
    if (!frame || !frame.atoms.length) return s
    const atoms = frame.atoms.slice()
    atoms[r.int(0, atoms.length - 1)] = derivedAtom(r)
    const level = s.mem[block.stamp].slice()
    level[block.index] = { ...frame, atoms }
    return { ...s, mem: { ...s.mem, [block.stamp]: level } }
  }
  if (choice === 4) return { ...s, stack: r.int(0, 1) ? [] : [{ pc: { addr: r.int(0, 9), label: r.pick(labels) }, label: r.pick(labels), regs: s.regs, ret: r.int(0, 9) }] }
  const imem = s.imem.slice()
  imem.splice(r.int(0, imem.length), 0, derivedInstr(r))
  return { ...s, imem }
}

// Theirs: FuzzChick, a derived state paired with itself, grown by its mutators and kept by coverage, starting from the seeds when it has any.
export const fuzzChickOf = (seeds: Variation[]): Strategy => {
  return (table, seed, limitMs) => {
    const r = randomFor(seed)
    const { queue, keep } = corpus()
    queue.push(...seeds)
    const mutatePair = ({ obs, a, b }: Variation): Variation =>
      r.pick<() => Variation>([
        (): Variation => ({ obs, a: mutateState(r, a), b }),
        (): Variation => ({ obs, a, b: mutateState(r, b) }),
        (): Variation => ({ obs, a: mutateState(r, a), b: mutateState(r, b) }),
        (): Variation => ({ obs, a, b: a }),
        (): Variation => ({ obs, a: b, b }),
        (): Variation => ({ obs: r.pick(labels), a, b }),
      ])()
    const next = (): Variation => {
      const parent = queue.length && r.int(0, 9) > 0 ? r.pick(queue) : undefined
      if (!parent) {
        const s = derivedState(r)
        return { obs: r.pick(labels), a: s, b: s }
      }
      let variation = parent
      for (let stacked = r.int(1, 4); stacked > 0; stacked--) variation = mutatePair(variation)
      return variation
    }

    return search(table, limitMs, next, keep)
  }
}
