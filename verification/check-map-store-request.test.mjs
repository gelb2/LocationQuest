// node --test verification/check-map-store-request.test.mjs
// The proxy's request to the map store (Cloudflare R2): reads only, and no cookie or token leaves for the store's host.
// [보안 시험 기록](../records/SECURITY-PROBE-20261213.md)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mapStoreHeaders } from '../src/shared/server/map-store/request.ts'

const browser = new Headers({
  cookie: '__Host-lq-access=1.2.x; __Host-lq-session=s; __Host-lq-admin=a', authorization: 'Bearer lqa_x', origin: 'https://evil.example',
  'x-forwarded-for': '203.0.113.9', referer: 'https://locationquest.example/game-map', accept: 'application/json', 'accept-encoding': 'gzip, br',
  range: 'bytes=0-99', 'if-none-match': '"e"', 'user-agent': 'phone',
})

test('지도 저장소에는 읽기 요청만 보낸다', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE']) assert.equal(mapStoreHeaders(method, browser), undefined, method)
  assert.ok(mapStoreHeaders('GET', browser))
  assert.ok(mapStoreHeaders('HEAD', browser))
})

test('지도 저장소에는 쿠키·토큰·출처·접속 주소를 보내지 않는다', () => {
  const sent = Object.fromEntries(mapStoreHeaders('GET', browser))
  assert.deepEqual(sent, { accept: 'application/json', 'accept-encoding': 'gzip, br', 'if-none-match': '"e"', range: 'bytes=0-99', 'user-agent': 'phone' })
})

test('보낼 헤더가 하나도 없는 요청에도 accept를 넣는다(빈 목록이면 Next.js가 헤더를 모두 넘긴다)', () => {
  const bare = new Headers({ cookie: '__Host-lq-session=s', authorization: 'Bearer lqa_x' })
  assert.deepEqual(Object.fromEntries(mapStoreHeaders('GET', bare)), { accept: '*/*' })
})
