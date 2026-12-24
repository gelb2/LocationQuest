import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { sameTag } from './same-tag.mjs'

test('압축한 응답의 W/ 가 붙어 돌아온 ETag도 같은 판이다', () => {
  for (const asked of ['"94b7"', 'W/"94b7"', '"old", W/"94b7"', '*']) assert.equal(sameTag(asked, '"94b7"'), true, asked)
  for (const asked of [null, '', '"94b8"', 'W/"94b8"']) assert.equal(sameTag(asked, '"94b7"'), false, String(asked))
})

test('아르고스 문구의 응답이 이 비교를 쓴다', () => {
  assert.match(readFileSync(new URL('../../app/api/map/argos-copy/route.ts', import.meta.url), 'utf8'), /sameTag\(request\.headers\.get\('if-none-match'\), found\.tag\)/)
})
