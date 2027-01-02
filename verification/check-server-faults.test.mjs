// node --test verification/check-server-faults.test.mjs
// The 2026-12-13 audit's fault injections on the real source, with the driver and the network replaced: a write whose answer is lost
// is applied once (C01), and a photo redirect to no address rejects the fetch instead of escaping it, inside one deadline (C04).
// 정본: [첫 운영 방식](../INFRASTRUCTURE-MIGRATION-CANON.md#2-첫-운영-방식과-공급사-의존성) · [AI 앱 수락·제출](../USER-LLM-CANON.md#ai-앱-수락제출)
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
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

// 요청 상한: 접속 주소가 없어도 세고, 화면 오류 보고는 DB 없이 센다. [같은 통신망의 상한](../INFRASTRUCTURE-MIGRATION-CANON.md#같은-통신망의-상한)
function limiter(now = { value: 7 * 3_600_000 }) {
  const counts = new Map(), queried = [], noted = []
  const response = load('src/shared/http/response.ts', {}, { Response })
  const limits = load('src/shared/server/request-limit.ts', {
    'server-only': {}, '@/shared/http/response': response, './visits': { noteLimited: action => noted.push(action) },
    './postgres': { db: () => ({ query: async (_sql, [bucket]) => {
      const key = bucket.toString('hex')
      queried.push(key)
      counts.set(key, (counts.get(key) ?? 0) + 1)
      return { rows: [{ used: counts.get(key) }] }
    } }) },
  }, { process: { env: { LOCATIONQUEST_OFFER_KEY: 'synthetic-key' } }, Date: { now: () => now.value } })
  return { limits, response, queried, noted, now }
}
const from = headers => new Request('https://example.invalid/api', { headers })
const limited = retryAfter => error => error.status === 429 && error.code === 'TOO_MANY_REQUESTS' && error.retryAfter === retryAfter

test('접속 주소가 없는 요청도 한 칸에서 세고 상한에서 429다', async () => {
  const { limits, queried, noted } = limiter()
  for (let used = 0; used < 300; used++) await limits.limitRequests('mcp_client', from({}))
  await assert.rejects(limits.limitRequests('mcp_client', from({ 'x-forwarded-for': ' ' })), limited(3600))
  assert.equal(queried.length, 301)
  assert.equal(new Set(queried).size, 1)
  assert.deepEqual([...noted], ['mcp_client'])
  assert.equal(limits.callerNetwork(from({}).headers), 'unknown')
})

test('x-forwarded-for만 읽는다: 지어낸 cf-connecting-ip·x-real-ip는 칸을 바꾸지 않는다', async () => {
  const { limits, queried } = limiter()
  await limits.limitRequests('join', from({}))
  await limits.limitRequests('join', from({ 'cf-connecting-ip': '203.0.113.1' }))
  await limits.limitRequests('join', from({ 'x-real-ip': '203.0.113.2' }))
  assert.equal(new Set(queried).size, 1)
  await limits.limitRequests('join', from({ 'x-forwarded-for': '203.0.113.3, 10.0.0.1' }))
  await limits.limitRequests('join', from({ 'x-forwarded-for': '203.0.113.3', 'cf-connecting-ip': '203.0.113.9' }))
  await limits.limitRequests('join', from({ 'x-forwarded-for': '203.0.113.4' }))
  assert.equal(queried[3], queried[4])
  assert.equal(new Set(queried).size, 3)
  await limits.limitRequests('join', from({ 'x-forwarded-for': '2001:db8:1:2::1' }))
  await limits.limitRequests('join', from({ 'x-forwarded-for': '2001:db8:1:2:ffff::9' }))
  assert.equal(queried[6], queried[7])
})

test('화면 오류 보고는 통신망마다 한 시간 3,000번이고 DB를 부르지 않는다', () => {
  const { limits, queried, noted, now } = limiter()
  const one = from({ 'x-forwarded-for': '203.0.113.1' })
  for (let used = 0; used < 3000; used++) limits.limitFailures(one)
  assert.throws(() => limits.limitFailures(one), limited(3600))
  now.value += 3_599_500
  assert.throws(() => limits.limitFailures(one), limited(1))
  limits.limitFailures(from({ 'x-forwarded-for': '203.0.113.2' }))
  now.value += 500
  limits.limitFailures(one)
  assert.equal(queried.length, 0)
  assert.equal(noted[0], 'failures')
})

test('10,000곳을 넘은 새 통신망은 한 칸을 함께 쓰고, 앞에 온 곳은 제 칸을 쓴다', () => {
  const { limits } = limiter()
  const address = n => from({ 'x-forwarded-for': `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}` })
  for (let n = 0; n < 10_000; n++) limits.limitFailures(address(n))
  for (let n = 10_000; n < 13_000; n++) limits.limitFailures(address(n))
  assert.throws(() => limits.limitFailures(address(20_000)), limited(3600))
  limits.limitFailures(address(0))
})

test('POST /api/failures는 몰아 보내면 429와 Retry-After로 답하고 본문을 읽지 않는다', async () => {
  const { limits, response } = limiter()
  let read = 0, recorded = 0
  const route = load('src/app/api/failures/route.ts', {
    '@/features/screen-failures/web.server': { recordFailures: async () => { recorded++ } },
    '@/shared/http/json-body.server': { parseJsonBody: async () => { read++; return { failures: [] } } },
    '@/shared/http/response': response, '@/shared/server/auth': { requireWriteOrigin() {} },
    '@/shared/server/request-limit': limits,
  })
  const send = () => route.POST(new Request('https://example.invalid/api/failures', { method: 'POST' }))
  for (let sent = 0; sent < 3000; sent++) assert.equal((await send()).status, 200)
  const refused = await send()
  assert.equal(refused.status, 429)
  assert.equal(refused.headers.get('retry-after'), '3600')
  assert.equal((await refused.json()).code, 'TOO_MANY_REQUESTS')
  assert.equal(read, 3000)
  assert.equal(recorded, 3000)
})

test('폐기한 인증 앱의 API·서버 코드·웹 역할 실행 권한이 남아 있지 않다', () => {
  for (const file of ['src/app/api/admin/session/code/route.ts', 'src/app/api/admin/accounts/[id]/enrollment/route.ts',
    'src/shared/server/web-session/operator-code.ts']) assert.equal(existsSync(new URL(file, root)), false, file)
  const source = readdirSync(new URL('src', root), { recursive: true }).filter(file => /\.(ts|tsx|mjs)$/u.test(file))
    .map(file => readFileSync(new URL('src/' + file, root), 'utf8')).join('\n')
  assert.doesNotMatch(source, /operator-code|verifyOperatorCode|resetOperatorAuthenticator|session\/code|(begin|enroll|finish|reset)_operator_totp|LOCATIONQUEST_OPERATOR_KEY/u)
  const grants = readFileSync(new URL('db/runtime-grants.sql', root), 'utf8').replace(/--.*$/gmu, '')
  assert.doesNotMatch(grants, /operator_totp/u)
  for (const kept of ['create_operator_account(', 'change_operator_account_role(', 'close_operator_session(']) assert.ok(grants.includes(kept), kept)
})
