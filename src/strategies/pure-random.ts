import { labels } from '../../workload/src/rules.ts'
import { type Strategy, derivedState, randomFor, search } from './derived.ts'

// Base: two states generated apart under one observer, as FuzzChick's pure random baseline pairs them.
export const pureRandom: Strategy = (table, seed, limitMs) => {
  const r = randomFor(seed)
  return search(table, limitMs, () => ({ obs: r.pick(labels), a: derivedState(r), b: derivedState(r) }))
}
