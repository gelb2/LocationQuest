import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { serve } from './server.mjs'

test('정식 웹의 공개 파일, 지도 압축, 캐시, 녹음 구간과 익명 응답', async t => {
  const dir = await mkdtemp(join(import.meta.dirname, '.fixture-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'site'), map = join(root, 'game-map'), mode = join(root, 'game-mode')
  await mkdir(join(map, 'assets'), { recursive: true })
  await mkdir(join(mode, 'audio'), { recursive: true })
  const events = join(dir, 'map.json'), packed = gzipSync('tile')
  await writeFile(events, '{"events":[1]}')
  await writeFile(join(map, 'home.html'), 'entry')
  await writeFile(join(map, 'tile.json.gz'), packed)
  await writeFile(join(map, 'assets/index-A1234567.js'), 'asset')
  await writeFile(join(mode, 'audio/sound.m4a'), 'abcdef')
  await symlink(events, join(map, 'link.json'))
  await symlink(dir, join(mode, 'link'))
  await assert.rejects(serve(root, { events: join(map, 'link.json') }))
  const { origin, close, requests } = await serve(root, { events })
  t.after(close)
  const get = (path, headers, method) => fetch(origin + path, { headers, method })
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
  const home = await get('/game-map/home.html?debug&measure=1&seed=2')
  assert.match(home.headers.get('cache-control'), /no-store/)
  assert.equal(await home.text(), 'entry')
  const gz = await get('/game-map/tile.json.gz')
  assert.equal(gz.headers.get('content-encoding'), null)
  assert.deepEqual(Buffer.from(await gz.arrayBuffer()), packed)
  const script = await get('/game-map/assets/index-A1234567.js')
  assert.match(script.headers.get('cache-control'), /immutable/)
  assert.equal(await script.text(), 'asset')
  assert.equal((await get('/game-map/assets/index-A1234567.js', { 'if-none-match': script.headers.get('etag') })).status, 304)
  const audio = '/game-mode/audio/sound.m4a'
  for (const [range, expected] of [['bytes=0-1', 'ab'], ['bytes=2-', 'cdef'], ['bytes=-2', 'ef']]) {
    const part = await get(audio, { range })
    assert.equal(part.status, 206)
    assert.equal(part.headers.get('content-type'), 'audio/mp4')
    assert.equal(await part.text(), expected)
  }
  assert.equal((await get(audio, { range: 'bytes=9-' })).status, 416)
  assert.equal((await get(audio, {}, 'HEAD')).headers.get('content-length'), '6')
  assert.deepEqual(requests.at(-1), { path: audio, status: 200, bytes: 0 })
  assert.deepEqual(await (await get('/seoul-events/map.json')).json(), { events: [1] })
  assert.deepEqual(await (await get('/api/me/places?run=private')).json(), { places: [] })
  assert.deepEqual(await (await get('/api/map/argos-copy')).json(), { v: 1, revision: 0, items: [], talks: [] })
  for (const path of ['/seoul-events/other.json', '/game-map/link.json', '/game-mode/link/map.json',
    '/game-map/%2e%2e%2f%2e%2e%2fmap.json', '/game-map/%00.js', '/game-map/.private.json', '/api/me/private']) {
    assert.equal((await get(path)).status, 404)
  }
  assert.equal((await get(audio, {}, 'PUT')).status, 405)
  assert.equal(await readFile(join(mode, 'audio/sound.m4a'), 'utf8'), 'abcdef')
  assert.doesNotMatch(JSON.stringify(requests), /private|debug|127\.0\.0\.1/)
  await close()
})
