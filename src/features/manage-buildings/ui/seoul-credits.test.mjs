import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { creditsOf, pagePath, registryPath } from './seoul-credits.mjs'

test('the licenses page lists every used source of the registry', { skip: !existsSync(registryPath) && 'no registry yet' }, () => {
  const listed = new Set(JSON.parse(readFileSync(pagePath, 'utf8')).map(item => item.credit))
  const missing = creditsOf(JSON.parse(readFileSync(registryPath, 'utf8'))).filter(item => !listed.has(item.credit))
  assert.deepEqual(missing, [])
})

test('the credit list takes each used group once', () => {
  const credits = creditsOf({ groups: [{ use: true, credit: 'A', edition: 'x' }, { use: true, credit: 'A' }, { use: false, credit: 'B' }] })
  assert.deepEqual(credits, [{ credit: 'A', edition: 'x' }])
})
