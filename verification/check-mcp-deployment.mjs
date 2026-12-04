import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkBrief, checkDiscovery } from '../scripts/check-mcp-deployment.mjs'

const game = 'https://game.example'
const issuer = 'https://accounts.example/tenant'
const resource = game + '/mcp'
const metadata = game + '/.well-known/oauth-protected-resource/mcp'
const information = issuer.replace('/tenant', '/.well-known/oauth-authorization-server/tenant')

function fixture({ resourceFields = {}, oauthFields = {}, protectedStatus = 401, useOidc = false } = {}) {
  const requested = []
  const authorization = {
    issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
    revocation_endpoint: issuer + '/revoke', introspection_endpoint: issuer + '/introspect',
    response_types_supported: ['code'], code_challenge_methods_supported: ['S256'],
    client_id_metadata_document_supported: true, ...oauthFields,
  }
  return {
    requested,
    async fetcher(url, options) {
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers?.Authorization, undefined)
      requested.push(url)
      if (url === metadata) return Response.json({
        resource, authorization_servers: [issuer], scopes_supported: ['quest:read'], ...resourceFields,
      })
      if (url === resource) {
        assert.equal(options.method, 'POST')
        return new Response(null, { status: protectedStatus, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${metadata}"` } })
      }
      if (url === information && useOidc) return new Response(null, { status: 404 })
      if (url === information || url === issuer + '/.well-known/openid-configuration') {
        return Response.json(authorization)
      }
      assert.fail('preflight contacted an address outside the fixture')
    },
  }
}

test('MCP resource confirms HTTPS identifiers, auth challenge, PKCE and discovery', async () => {
  const { fetcher, requested } = fixture()
  assert.deepEqual(await checkDiscovery(game, issuer, fetcher), { resource, issuer, registration: 'CIMD' })
  assert.deepEqual(requested, [metadata, resource, information])
  const alternate = fixture({ useOidc: true, oauthFields: {
    client_id_metadata_document_supported: false, registration_endpoint: issuer + '/register',
  } })
  assert.equal((await checkDiscovery(game, issuer, alternate.fetcher)).registration, 'DCR')
})

test('MCP preflight rejects unprotected endpoints, wrong destinations and incomplete authorization', async () => {
  for (const [change, error] of [
    [{ protectedStatus: 200 }, /401/u],
    [{ resourceFields: { authorization_servers: ['https://unknown.example'] } }, /인가 서버/u],
    [{ resourceFields: { authorization_servers: [issuer, 'https://unknown.example'] } }, /인가 서버/u],
    [{ oauthFields: { code_challenge_methods_supported: ['plain'] } }, /PKCE/u],
    [{ oauthFields: { token_endpoint: 'https://other.example/token' } }, /출처/u],
    [{ oauthFields: { revocation_endpoint: undefined } }, /철회/u],
    [{ oauthFields: { client_id_metadata_document_supported: false } }, /동적 클라이언트 등록/u],
  ]) {
    const { fetcher } = fixture(change)
    await assert.rejects(checkDiscovery(game, issuer, fetcher), error)
  }
  const invalid = fixture()
  await assert.rejects(checkDiscovery('http://game.example', issuer, invalid.fetcher), /HTTPS/u)
  assert.deepEqual(invalid.requested, [])
})

test('MCP read probe permits only the approved public fields', () => {
  const active = { status: 'active_quest', place: '공원', instructions: '표지를 찍으세요', photoPoint: '정문' }
  assert.equal(checkBrief(active), 'active_quest')
  assert.equal(checkBrief({ status: 'no_active_quest' }), 'no_active_quest')
  assert.throws(() => checkBrief({ ...active, accountId: 'fixture' }), /허용하지/u)
  assert.throws(() => checkBrief({ status: 'multiple_active', coordinates: [] }), /허용하지/u)
})
