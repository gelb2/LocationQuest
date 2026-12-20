// node --test verification/check-server-faults.test.mjs
// The 2026-12-13 audit's fault injections on the real source, with the driver and the network replaced: a write whose answer is lost
// is applied once (C01), and a photo redirect to no address rejects the fetch instead of escaping it, inside one deadline (C04).
// 정본: [첫 운영 방식](../INFRASTRUCTURE-MIGRATION-CANON.md#2-첫-운영-방식과-공급사-의존성) · [AI 앱 수락·제출](../USER-LLM-CANON.md#ai-앱-수락제출)
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

const root = new URL('..', import.meta.url)
const require = createRequire(root)
const ts = require('typescript')

function load(file, mocks, context = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(new URL(file, root), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInNewContext(source, {
    exports, require: name => name in mocks ? mocks[name] : require(name), process: { env: { DATABASE_URL: 'unused-local-fake' } },
    console, Buffer, URL, setTimeout: () => 1, clearTimeout: () => {}, globalThis: {}, ...context,
  })
  return exports
}

/** A pool whose first query reaches the database and loses its answer, as a connection closed after the commit. */
function losingPool() {
  const applied = { count: 0 }
  class Pool {
    on() {}
    async query() {
      applied.count++
      if (applied.count === 1) throw Object.assign(new Error('response lost after commit'), { code: 'ECONNRESET' })
      return { rows: [{ applied: applied.count }] }
    }
  }
  return { applied, pg: load('src/shared/server/postgres.ts', { 'server-only': {}, './host.mjs': { onCloudflare: false }, pg: { Pool } }) }
}

test('C01 · 답을 잃은 쓰기는 한 번만 적용되고 오류가 호출자에게 간다', async () => {
  const { applied, pg } = losingPool()
  await assert.rejects(pg.db().query('INSERT INTO synthetic_counter VALUES (1)'), { code: 'ECONNRESET' })
  assert.equal(applied.count, 1)
})

test('C01 · 읽기로 표시한 조회만 끊긴 연결 뒤에 다시 보낸다', async () => {
  for (const send of [pg => pg.read('SELECT 1'), pg => pg.readNamed('SELECT 1', [])]) {
    const { applied, pg } = losingPool()
    assert.deepEqual((await send(pg)).rows, [{ applied: 2 }])
    assert.equal(applied.count, 2)
  }
})

function photoFetch(now) {
  const calls = []
  const photo = load('src/features/quest-mcp/server/photo-fetch.ts', {
    'server-only': {}, './client-metadata': { publicAddress: () => true },
    'node:https': {
      request: (url, _options, respond) => {
        const call = Object.assign(new EventEmitter(), { end() {}, destroy() { call.destroyed = true } })
        calls.push({ url: String(url), respond, call })
        return call
      },
    },
  }, {
    Date: { now: () => now.value },
    setTimeout: (_run, delay) => { calls.at(-1).delay = delay; return 1 },
  })
  return { photo, calls }
}

test('C04 · 주소가 아닌 리다이렉트는 콜백 밖으로 나가지 않고 가져오기를 거절한다', async () => {
  const { photo, calls } = photoFetch({ value: 0 })
  const fetched = photo.fetchPublicImage('https://example.invalid/image', 1024)
  calls[0].respond({ statusCode: 302, headers: { location: 'http://[' }, resume() {} })
  await assert.rejects(fetched, error => error instanceof photo.ImageFetchRefused && error.message === 'redirect address')
  assert.equal(calls[0].call.destroyed, true)
})

test('C04 · 리다이렉트 뒤의 요청은 처음 요청의 10초 기한에서 남은 시간만 쓴다', async () => {
  const now = { value: 1_000 }
  const { photo, calls } = photoFetch(now)
  const fetched = photo.fetchPublicImage('https://example.invalid/first', 1024)
  assert.equal(calls[0].delay, 10_000)
  now.value += 6_000
  calls[0].respond({ statusCode: 302, headers: { location: '/second' }, resume() {} })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls[1].url, 'https://example.invalid/second')
  assert.equal(calls[1].delay, 4_000)
  now.value += 4_000
  calls[1].respond({ statusCode: 302, headers: { location: '/third' }, resume() {} })
  await assert.rejects(fetched, error => error instanceof photo.ImageFetchRefused && error.message === 'timeout')
  assert.equal(calls.length, 2)
})
