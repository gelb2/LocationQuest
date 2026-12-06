import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkBrief, checkDiscovery, checkTools } from '../scripts/check-mcp-deployment.mjs'

const game = 'https://game.example'
const issuer = 'https://accounts.example/tenant'
const resource = game + '/mcp'
const operatorResource = game + '/mcp/operator'
const metadata = game + '/.well-known/oauth-protected-resource/mcp'
const root = game + '/.well-known/oauth-protected-resource'
const information = issuer.replace('/tenant', '/.well-known/oauth-authorization-server/tenant')

function fixture({ resourceFields = {}, operatorFields = {}, oauthFields = {}, protectedStatus = 401, operatorStatus = 401, useOidc = false,
  off = false } = {}) {
  const requested = []
  const authorization = {
    issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token',
    revocation_endpoint: issuer + '/revoke', registration_endpoint: issuer + '/register',
    response_types_supported: ['code'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['quest:read', 'quest:join', 'course:personal', 'cms:draft'], client_id_metadata_document_supported: true, ...oauthFields,
  }
  const participant = { resource, authorization_servers: [issuer], scopes_supported: ['quest:read', 'quest:join', 'course:personal'], ...resourceFields }
  const challenge = (status, document) => new Response(null, { status, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${document}"` } })
  return {
    requested,
    async fetcher(url, options) {
      assert.equal(options.redirect, 'error')
      assert.equal(options.headers?.Authorization, undefined)
      requested.push(url)
      if (off) return new Response(null, { status: 404 })
      if (url === metadata || url === root) return Response.json(participant)
      if (url === metadata + '/operator') return Response.json({ resource: operatorResource, authorization_servers: [issuer], scopes_supported: ['cms:draft'], ...operatorFields })
      if (url === resource || url === operatorResource) {
        assert.equal(options.method, 'POST')
        return url === resource ? challenge(protectedStatus, metadata) : challenge(operatorStatus, metadata + '/operator')
      }
      if (url === information && useOidc) return new Response(null, { status: 404 })
      if (url === information || url === issuer + '/.well-known/openid-configuration') return Response.json(authorization)
      assert.fail('preflight contacted an address outside the fixture')
    },
  }
}

test('Both MCP resources confirm HTTPS identifiers, auth challenges, PKCE and discovery', async () => {
  const { fetcher, requested } = fixture()
  assert.deepEqual(await checkDiscovery(game, issuer, fetcher), { resource, operatorResource, issuer, registration: 'CIMD+DCR' })
  assert.deepEqual(requested, [metadata, resource, root, metadata + '/operator', operatorResource, information])
  const alternate = fixture({ useOidc: true, oauthFields: { client_id_metadata_document_supported: false } })
  assert.equal((await checkDiscovery(game, issuer, alternate.fetcher)).registration, 'DCR')
})

test('The game itself as the authorization server: no second address', async () => {
  const own = { issuer: game, authorization_endpoint: game + '/api/oauth/authorize', token_endpoint: game + '/api/oauth/token',
    revocation_endpoint: game + '/api/oauth/revoke', registration_endpoint: game + '/api/oauth/register', token_endpoint_auth_methods_supported: ['none'],
    response_types_supported: ['code'], code_challenge_methods_supported: ['S256'], scopes_supported: ['quest:read', 'cms:draft'],
    client_id_metadata_document_supported: true }
  const fetcher = async (url, options) => {
    if (url === metadata || url === root) return Response.json({ resource, authorization_servers: [game], scopes_supported: ['quest:read'] })
    if (url === metadata + '/operator') return Response.json({ resource: operatorResource, authorization_servers: [game], scopes_supported: ['cms:draft'] })
    if (url === resource || url === operatorResource) {
      return new Response(null, { status: 401, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${url === resource ? metadata : metadata + '/operator'}"` } })
    }
    if (url === game + '/.well-known/oauth-authorization-server') return Response.json(own)
    assert.fail('unexpected ' + url + ' ' + options.method)
  }
  assert.deepEqual(await checkDiscovery(game, undefined, fetcher), { resource, operatorResource, issuer: game, registration: 'CIMD+DCR' })
})

test('MCP preflight rejects MCP turned off, unprotected endpoints, wrong destinations and incomplete authorization', async () => {
  for (const [change, error] of [
    [{ off: true }, /꺼져/u],
    [{ protectedStatus: 200 }, /401/u],
    [{ operatorStatus: 200 }, /운영 토큰 없는/u],
    [{ resourceFields: { authorization_servers: ['https://unknown.example'] } }, /인가 서버/u],
    [{ resourceFields: { authorization_servers: [issuer, 'https://unknown.example'] } }, /인가 서버/u],
    [{ operatorFields: { scopes_supported: ['cms:draft', 'quest:read'] } }, /운영 보호 리소스/u],
    [{ oauthFields: { code_challenge_methods_supported: ['plain'] } }, /PKCE/u],
    [{ oauthFields: { token_endpoint: 'https://other.example/token' } }, /출처/u],
    [{ oauthFields: { revocation_endpoint: undefined } }, /철회/u],
    [{ oauthFields: { scopes_supported: ['quest:read'] } }, /cms:draft/u],
    [{ oauthFields: { token_endpoint_auth_methods_supported: ['client_secret_basic'] } }, /공개 클라이언트/u],
    [{ oauthFields: { client_id_metadata_document_supported: false, registration_endpoint: undefined } }, /동적 클라이언트 등록/u],
  ]) {
    const { fetcher } = fixture(change)
    await assert.rejects(checkDiscovery(game, issuer, fetcher), error, JSON.stringify(change))
  }
  const invalid = fixture()
  await assert.rejects(checkDiscovery('http://game.example', issuer, invalid.fetcher), /HTTPS/u)
  assert.deepEqual(invalid.requested, [])
})

test('MCP read probe permits only the approved public fields and the participant tools', () => {
  const links = { url: 'https://game.example/quests/1', recordUrl: 'https://game.example/account' }
  const active = { status: 'active_quest', place: '공원', instructions: '표지를 찍으세요', photoPoint: '정문', ...links }
  assert.equal(checkBrief(active), 'active_quest')
  assert.equal(checkBrief({ status: 'no_active_quest', ...links, url: 'https://game.example/' }), 'no_active_quest')
  assert.throws(() => checkBrief({ status: 'no_active_quest' }), /허용하지/u)
  assert.throws(() => checkBrief({ ...active, accountId: 'fixture' }), /허용하지/u)
  assert.throws(() => checkBrief({ status: 'multiple_active', coordinates: [] }), /허용하지/u)
  const brief = { name: 'get_current_quest_brief', annotations: { readOnlyHint: true } }
  assert.equal(checkTools([brief, { name: 'find_courses' }, { name: 'join_course' }]), 3)
  assert.throws(() => checkTools([brief, { name: 'save_draft' }]), /도구/u)
  assert.throws(() => checkTools([{ ...brief, annotations: {} }]), /도구/u)
})
