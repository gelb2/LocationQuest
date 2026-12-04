import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:https'

const [keyFile, certFile, callback, clientId, secret] = process.argv.slice(2)
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 })
const wrong = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...keys.publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' }
const codes = new Map()
const attempts = { exchange: 0 }

const server = createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, async (request, response) => {
  const issuer = 'https://127.0.0.1:' + server.address().port
  const url = new URL(request.url, issuer)
  const json = (status, value) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
  try {
    if (url.pathname === '/.well-known/openid-configuration') return json(200, {
      issuer, authorization_endpoint: issuer + '/authorize', token_endpoint: issuer + '/token', jwks_uri: issuer + '/jwks',
      response_types_supported: ['code'], subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'], token_endpoint_auth_methods_supported: ['client_secret_basic'],
      code_challenge_methods_supported: ['S256'],
    })
    if (url.pathname === '/jwks') return json(200, { keys: [jwk] })
    if (url.pathname === '/proof') return json(200, attempts)
    if (url.pathname === '/authorize') {
      const fields = url.searchParams
      assert.equal(fields.get('redirect_uri'), callback)
      assert.equal(fields.get('client_id'), clientId)
      assert.equal(fields.get('scope'), 'openid')
      assert.equal(fields.get('code_challenge_method'), 'S256')
      assert.equal(fields.get('response_type'), 'code')
      const state = fields.get('state')
      assert(state?.length >= 32 && fields.get('nonce')?.length >= 32)
      const code = randomBytes(32).toString('base64url')
      const decision = fields.get('fixture')
      if (decision !== 'deny') codes.set(code, {
        challenge: fields.get('code_challenge'), nonce: fields.get('nonce'), acr: fields.get('acr_values'), decision,
      })
      const next = new URL(callback)
      next.search = new URLSearchParams(decision === 'deny' ? { error: 'access_denied', state } : { code, state })
      return response.writeHead(303, { Location: next.href }).end()
    }
    if (url.pathname !== '/token') return json(404, {})
    attempts.exchange++
    const auth = request.headers.authorization?.match(/^Basic ([A-Za-z0-9+/]+=*)$/u)?.[1]
    const pair = Buffer.from(auth ?? '', 'base64').toString('utf8').split(':')
    const [identity, password] = pair.map(value => decodeURIComponent(value.replace(/\+/gu, ' ')))
    if (pair.length !== 2 || identity !== clientId || password !== secret) {
      attempts.failure = 'client_auth'
      return json(400, { error: 'invalid_client' })
    }
    let body = ''
    for await (const chunk of request) body += chunk
    const values = new URLSearchParams(body)
    const code = values.get('code')
    const granted = codes.get(code)
    codes.delete(code)
    const challenge = createHash('sha256').update(values.get('code_verifier') ?? '').digest('base64url')
    if (!granted || challenge !== granted.challenge || values.get('redirect_uri') !== callback) {
      attempts.failure = !granted ? 'code' : challenge !== granted.challenge ? 'pkce' : 'redirect'
      return json(400, { error: 'invalid_grant' })
    }
    const time = Math.floor(Date.now() / 1000)
    const claims = {
      iss: issuer, aud: clientId, sub: granted.decision === 'unlinked' ? 'out-of-scope' : 'enrolled-player',
      nonce: granted.decision === 'nonce' ? 'bad-nonce' : granted.nonce, iat: time, exp: time + 60,
    }
    if (granted.acr) {
      claims.acr = granted.decision === 'wrong-acr' ? 'other' : granted.acr
      if (granted.decision !== 'missing-auth-time') {
        claims.auth_time = granted.decision === 'old-auth-time' ? time - 3600 : time
      }
    }
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
    const content = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + encode(claims)
    const proof = sign('RSA-SHA256', Buffer.from(content), granted.decision === 'signature' ? wrong.privateKey : keys.privateKey)
    return json(200, { token_type: 'Bearer', access_token: 'fixture-access-ignored', id_token: content + '.' + proof.toString('base64url') })
  } catch {
    attempts.failure = 'fixture_handler'
    json(400, { error: 'fixture_request_failure' })
  }
})
server.listen(0, '127.0.0.1', () => console.log(server.address().port))
