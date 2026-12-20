// node --test cloudflare/cache.test.mjs — the worker's page cache and tags with a stand-in for the Durable Object's storage.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { incrementalCache, tagCache } from './cache.mjs'

const kept = new Map(), built = new Map([['/cdn-cgi/_lq/pages/a%20b.cache', { type: 'app', html: '만든 화면' }]])
const kv = {
  get: key => structuredClone(kept.get(key)), put: (key, value) => void kept.set(key, structuredClone(value)), delete: key => kept.delete(key),
  list: ({ prefix }) => [...kept].filter(([key]) => key.startsWith(prefix)),
}
const ASSETS = { fetch: async url => { const found = built.get(new URL(url).pathname); return found ? Response.json(found) : new Response(null, { status: 404 }) } }
globalThis[Symbol.for('__cloudflare-context__')] = { env: { ASSETS }, ctx: { storage: { kv } } }
process.env.OPEN_NEXT_BUILD_ID = 'first'

test('화면은 정한 시간까지 두고 지나면 다시 만든다', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: 1_000_000 })
  await incrementalCache.set('home', { type: 'app', html: '첫 화면', revalidate: 1800 })
  assert.equal((await incrementalCache.get('home')).value.html, '첫 화면')
  context.mock.timers.tick(1_799_000)
  assert.equal((await incrementalCache.get('home')).lastModified, 1_000_000)
  context.mock.timers.tick(2_000)
  assert.equal(await incrementalCache.get('home'), null)
})

test('빌드가 만든 화면은 파일에서 읽고, 폴더 밖 이름은 읽지 않는다', async () => {
  assert.equal((await incrementalCache.get('a b')).value.html, '만든 화면')
  assert.equal(await incrementalCache.get('../walk-grid'), null)
  assert.equal(await incrementalCache.get('none', 'fetch'), null)
})

test('바로 끝낸 표시는 전에 만든 화면만 버린다', async context => {
  context.mock.timers.enable({ apis: ['Date'], now: 5_000_000 })
  await tagCache.writeTags([{ tag: 'visitors', expire: 5_000_000 }])
  assert.equal(await tagCache.hasBeenRevalidated(['visitors'], 4_999_000), true)
  assert.equal(await tagCache.hasBeenRevalidated(['visitors'], 5_000_001), false)
  assert.equal(await tagCache.hasBeenRevalidated(['other'], 4_999_000), false)
})

test('새 빌드가 화면을 두면 앞 빌드의 화면을 지운다', async () => {
  process.env.OPEN_NEXT_BUILD_ID = 'second'
  await incrementalCache.set('home', { type: 'app', html: '새 화면' })
  assert.deepEqual([...kept.keys()].filter(key => key.startsWith('page:')), ['page:second:cache:home'])
})
