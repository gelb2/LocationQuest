// node --conditions=react-server --test verification/check-site-access.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, passwordMatches } from '../src/shared/server/password.ts'
import { accessReturnPath } from '../src/shared/site-access/contract.ts'

test('계정 암호는 일치하는 해시만 허용한다', async () => {
  const hash = await hashPassword('시험암호')
  assert.match(hash, /^s1\.[\w-]{22}\.[\w-]{43}$/u)
  assert.equal(await passwordMatches('시험암호', hash), true)
  assert.equal(await passwordMatches('다른암호', hash), false)
})

test('복귀 주소는 같은 출처의 경로와 검색값만 받는다', () => {
  assert.equal(accessReturnPath('/admin/settings?tab=gate'), '/admin/settings?tab=gate')
  assert.equal(accessReturnPath('/account/connect?client_id=https%3A%2F%2Fexample.org'), '/account/connect?client_id=https%3A%2F%2Fexample.org')
  for (const unsafe of ['https://example.org', '//example.org', '//locationquest.invalid', '/\\example.org',
    '/%2Fexample.org', '/%5Cexample.org', '/%0D%0A', '/a/../access', '/%61ccess', ['/admin']]) {
    assert.equal(accessReturnPath(unsafe), '/')
  }
})
