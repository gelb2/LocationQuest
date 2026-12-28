// Seoul sources shown on /licenses. notices.json beside the registry sorts every used group (`use: true`) into one of three:
//   public   the page shows it: name, provider, terms of use and address. A source that only the courses use has no group
//            in the registry, so it is listed with `groups: []` and its own `edition`
//   common   the page already shows it in the list above, which Gwangju's map shares
//   internal the page leaves it out, with the reason: compared only, or our own working files
// `node src/features/manage-buildings/ui/seoul-credits.mjs` rewrites src/shared/licenses/seoul-sources.json from the two files.
// `node --test src/features/manage-buildings/ui/seoul-credits.test.mjs` checks that no used group is left unsorted and the page is current.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
export const registryPath = root + 'game-map/tools/factory/sources/registry.json'
export const noticesPath = root + 'game-map/tools/factory/sources/notices.json'
export const pagePath = root + 'src/shared/licenses/seoul-sources.json'

/** Used groups that notices.json does not name, and names in it that are not used groups. */
export function unsorted(registry, notices) {
  const used = new Set(registry.groups.filter(group => group.use).map(group => group.id))
  const named = new Set([...notices.public.flatMap(item => item.groups), ...Object.keys(notices.common), ...Object.keys(notices.internal)])
  return { missing: [...used].filter(id => !named.has(id)), unknown: [...named].filter(id => !used.has(id)) }
}

export function creditsOf(registry, notices) {
  const groups = new Map(registry.groups.map(group => [group.id, group]))
  return notices.public.map(({ groups: [first], ...item }) => {
    const edition = item.edition ?? (groups.get(first)?.edition ?? '').replace(/^AL_\w+ | *\(CC [^)]*\)/g, '')
    return edition ? { ...item, edition } : item
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [registry, notices] = [registryPath, noticesPath].map(path => JSON.parse(readFileSync(path, 'utf8')))
  const { missing, unknown } = unsorted(registry, notices)
  if (missing.length || unknown.length) throw new Error(`notices.json: not sorted ${missing.join(', ') || '-'} · not in use ${unknown.join(', ') || '-'}`)
  const credits = creditsOf(registry, notices)
  writeFileSync(pagePath, '[\n' + credits.map(item => '  ' + JSON.stringify(item)).join(',\n') + '\n]\n')
  console.log(credits.length + ' sources written to src/shared/licenses/seoul-sources.json')
}
