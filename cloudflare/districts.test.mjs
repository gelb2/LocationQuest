import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { district, districtFile } from './districts.mjs'

const readerPaths = ['/seoul-events/reader-directory.json', '/seoul-events/reader-index.json']
const stored = { 'districts/en/seoul/jongno.html': '<p>Jongno-gu</p>', ...Object.fromEntries(readerPaths.map(path => ['districts' + path, '{"origin":"https://example.test"}'])) }
const env = { MAPS: { async get(key, { onlyIf } = {}) {
  if (!(key in stored)) return null
  // R2는 조건을 머리글이나 이름표 하나로만 받는다. 이름표 여럿을 배열로 주면 500이 났다(2026-12-26).
  assert.ok(onlyIf === undefined || onlyIf instanceof Headers)
  const same = onlyIf?.get('if-none-match').split(', ').includes('"abc"')
  return { httpEtag: '"abc"', uploaded: new Date(0), writeHttpMetadata: headers => headers.set('Content-Type', key.endsWith('.json') ? 'application/json' : 'text/html; charset=utf-8'), ...(!same && { body: new Response(stored[key]).body }) }
} } }
const ask = (path, options = {}) => { const url = new URL(path, 'https://example.test'); return district(new Request(url, options), env, url, { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "script-src 'self'" }) }

test('자치구 주소만 받고 나머지는 앱에 넘긴다', () => {
  assert.deepEqual(districtFile('/ja/seoul/jung'), { key: 'districts/ja/seoul/jung.html', page: true })
  assert.deepEqual(districtFile('/en/seoul/'), { move: '/en/seoul' })
  assert.deepEqual(districtFile('/seoul', 'fr-FR,fr;q=0.9,de;q=0.8'), { move: '/de/seoul' })
  assert.deepEqual(districtFile('/seoul', 'fr-FR'), { move: '/en/seoul' })
  for (const path of ['/', '/fr/seoul', '/en/seoul/busan', '/en/seoul/jongno/x', '/seoul-events/status.json', '/runs/seoul']) assert.equal(districtFile(path), undefined, path)
})

test('감시 워크플로가 읽는 파일은 모두 공개 목록에 있다', () => {
  const watch = readFileSync(new URL('../.github/workflows/seoul-districts-watch.yml', import.meta.url), 'utf8')
  const read = watch.match(/\/seoul-events\/[\w-]+\.json/gu) ?? []
  assert.ok(read.length > 0)
  for (const path of read) assert.ok(districtFile(path), path)
})

test('저장한 화면을 그대로 답하고 바뀌지 않았으면 304다', async () => {
  const page = await ask('/en/seoul/jongno')
  assert.equal(page.status, 200); assert.equal(await page.text(), '<p>Jongno-gu</p>')
  assert.equal(page.headers.get('content-security-policy'), null)
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff')
  for (const tag of ['"abc"', 'W/"abc"', '"old", W/"abc"']) assert.equal((await ask('/en/seoul/jongno', { headers: { 'If-None-Match': tag } })).status, 304, tag)
  const head = await ask('/en/seoul/jongno', { method: 'HEAD' })
  assert.equal(head.status, 200); assert.equal(await head.text(), '')
  assert.equal((await ask('/en/seoul/jongno', { method: 'POST' })).status, 405)
})

test('아직 올리지 않은 화면은 404고 저장하지 않게 한다', async () => {
  const none = await ask('/en/seoul/jung')
  assert.equal(none.status, 404); assert.match(none.headers.get('cache-control'), /no-store/u)
})

test('앱의 자치구 색인과 원문 주소 목록을 JSON으로 답한다', async () => {
  for (const path of readerPaths) {
    const found = await ask(path)
    assert.equal(found.status, 200, path)
    assert.equal(found.headers.get('content-type'), 'application/json')
    assert.equal(found.headers.get('cache-control'), 'public, max-age=300')
    assert.deepEqual(await found.json(), { origin: 'https://example.test' })
    assert.equal((await ask(path, { headers: { 'If-None-Match': 'W/"abc"' } })).status, 304)
    const head = await ask(path, { method: 'HEAD' })
    assert.equal(head.status, 200); assert.equal(await head.text(), '')
    assert.equal((await ask(path, { method: 'POST' })).status, 405)
  }
})
