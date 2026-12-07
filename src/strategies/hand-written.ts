import { handVariation } from '../register/generation.ts'
import { type Strategy, randomFor, search } from './derived.ts'

// The authors' hand-written SSNI generator.
export const handWritten: Strategy = (table, seed, limitMs) => {
  const r = randomFor(seed)
  return search(table, limitMs, () => handVariation(r))
}
