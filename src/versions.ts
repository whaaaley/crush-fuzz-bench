import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'

export const benchRoot = join(import.meta.dirname, '..')
export const fuzzRoot = join(benchRoot, '../crush-fuzz')

const manifest = z.object({ version: z.string() })

// The version a checkout's install resolved a package to, rather than the range its manifest asks for.
export const installedVersionOf = (root: string, name: string): string => manifest.parse(JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'))).version

// The exact crush and Vite+ the crush-fuzz workload installs: crush as crush-fuzz's own install resolved it, Vite+ as this bench's did.
export const workloadVersions = { '@whaaaley/crush': installedVersionOf(fuzzRoot, '@whaaaley/crush'), 'vite-plus': installedVersionOf(benchRoot, 'vite-plus') }

// A hash of a checkout's source folders, which names them whether or not their edits are committed.
export const sourceHashOf = (root: string, folders: string[]): string => {
  const hash = createHash('sha256')
  for (const folder of folders) {
    const files = readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).toSorted()
    for (const file of files) if (file.endsWith('.ts') || file.endsWith('.json')) hash.update(join(folder, file)).update(readFileSync(join(root, folder, file)))
  }
  return hash.digest('hex').slice(0, 12)
}
