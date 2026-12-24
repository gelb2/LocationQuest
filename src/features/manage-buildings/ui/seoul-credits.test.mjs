import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { creditsOf, noticesPath, pagePath, registryPath, unsorted } from './seoul-credits.mjs'

const [registry, notices, page] = [registryPath, noticesPath, pagePath].map(path => JSON.parse(readFileSync(path, 'utf8')))

test('every used source of the registry is public, common or internal', () => {
  assert.deepEqual(unsorted(registry, notices), { missing: [], unknown: [] })
  assert.deepEqual(unsorted({ groups: [{ id: 'a', use: true }, { id: 'b', use: false }] }, { public: [], common: {}, internal: { c: '' } }), { missing: ['a'], unknown: ['c'] })
})

test('the licenses page lists the public sources with provider, terms and address', () => {
  assert.deepEqual(page, creditsOf(registry, notices))
  for (const item of page) for (const key of ['name', 'from', 'license', 'url']) assert.ok(item[key], `${item.name} · ${key}`)
})

test('sources the map reads stay on the page, and working files stay off it', () => {
  // Readers whose values reach the map. `audit` and `agents` only compare (sources/groups.py).
  const compares = new Set(['sources', 'audit', 'agents']), ours = /^(team-|stopped-work|landmark-(canon|evidence)|map-lists|closeups|place-candidates|photos)/
  const hidden = registry.groups.filter(group => group.id in notices.internal && !ours.test(group.id))
  for (const group of hidden) assert.ok(group.uses.every(use => compares.has(use.reader)), `${group.id} reaches the map`)
})

test('the shared names in notices.json are on the page', () => {
  const source = readFileSync(new URL('../../../app/licenses/page.tsx', import.meta.url), 'utf8')
  for (const name of Object.values(notices.common)) assert.ok(source.includes(`name: '${name}'`), name)
})
