// node --conditions=react-server --test verification/check-site-access.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, passwordMatches } from '../src/shared/server/password.ts'
import { accessCookieOptions, signAccessCookie, signedAccessVersion } from '../src/shared/server/site-access/cookie.ts'
import { accessReturnPath, isAccessPassword } from '../src/shared/site-access/contract.ts'

test('접근 암호는 4~32자를 검증하고 같은 방식으로 해시를 비교한다', async () => {
  assert.equal(isAccessPassword('abc'), false)
  assert.equal(isAccessPassword('a'.repeat(32)), true)
  assert.equal(isAccessPassword('a'.repeat(33)), false)
  assert.equal(isAccessPassword(1234), false)
  assert.equal(isAccessPassword('😀😀'), false)
  assert.equal(isAccessPassword('😀'.repeat(32)), true)
  const hash = await hashPassword('시험암호')
  assert.match(hash, /^s1\.[\w-]{22}\.[\w-]{43}$/u)
  assert.equal(await passwordMatches('시험암호', hash), true)
  assert.equal(await passwordMatches('다른암호', hash), false)
})

test('쿠키는 발급한 판본에서만 사용할 수 있고 30일 뒤 만료된다', () => {
  const now = 1_800_000_000_000, key = 'local-test-key', version = 5
  const token = signAccessCookie(key, version, now)
  assert.equal(signedAccessVersion(key, token, now), version)
  assert.notEqual(signedAccessVersion(key, token, now), version + 1)
  assert.equal(signedAccessVersion(key, token.replace(/^5\./u, '6.'), now), undefined)
  assert.equal(signedAccessVersion('other-key', token, now), undefined)
  assert.equal(signedAccessVersion(key, token, now + (accessCookieOptions.maxAge - 1) * 1000), version)
  assert.equal(signedAccessVersion(key, token, now + 30 * 24 * 60 * 60 * 1000), undefined)
})

test('복귀 주소는 같은 출처의 경로와 검색값만 받는다', () => {
  assert.equal(accessReturnPath('/admin/settings?tab=gate'), '/admin/settings?tab=gate')
  assert.equal(accessReturnPath('/account/connect?client_id=https%3A%2F%2Fexample.org'), '/account/connect?client_id=https%3A%2F%2Fexample.org')
  for (const unsafe of ['https://example.org', '//example.org', '//locationquest.invalid', '/\\example.org',
    '/%2Fexample.org', '/%5Cexample.org', '/%0D%0A', '/a/../access', '/%61ccess', ['/admin']]) {
    assert.equal(accessReturnPath(unsafe), '/')
  }
})
