// Seoul sources shown on /licenses: every group of the sources registry that is used (`use: true`), by its credit text.
// `node src/features/manage-buildings/ui/seoul-credits.mjs` rewrites src/app/licenses/seoul-sources.json from the registry.
// `node --test src/features/manage-buildings/ui/seoul-credits.test.mjs` checks that the page lists every credit of the registry.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
export const registryPath = root + 'game-map/tools/factory/sources/registry.json'
export const pagePath = root + 'src/app/licenses/seoul-sources.json'

export function creditsOf(registry) {
  const seen = new Map()
  for (const group of registry.groups ?? []) if (group.use && group.credit && !seen.has(group.credit)) seen.set(group.credit, group.edition ?? '')
  return [...seen].map(([credit, edition]) => edition ? { credit, edition } : { credit })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const credits = creditsOf(JSON.parse(readFileSync(registryPath, 'utf8')))
  writeFileSync(pagePath, JSON.stringify(credits, null, 2) + '\n')
  console.log(credits.length + ' credits written to src/app/licenses/seoul-sources.json')
}
