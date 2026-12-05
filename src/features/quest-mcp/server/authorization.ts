import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { webOrigin } from '@/shared/server/web-session/origin'

// The authorization server of the game's own accounts for the participant's AI host. [인가 서버](../../../../USER-LLM-CANON.md#인가-서버)
export const questReadScope = 'quest:read'
export const questJoinScope = 'quest:join'
export const personalScope = 'course:personal'
/** The participant resource takes quest:read, alone or with quest:join and course:personal; nothing else (PRD LQ-02). Written in this order. */
const participantScopes = [questReadScope, `${questReadScope} ${questJoinScope}`, `${questReadScope} ${personalScope}`,
  `${questReadScope} ${questJoinScope} ${personalScope}`]

/** The scope as stored and granted, or undefined when it is not one the participant resource takes. */
export function participantScope(value: string) {
  const asked = [...new Set(value.split(' ').filter(Boolean))]
  return participantScopes.find(scope => scope.split(' ').length === asked.length && asked.every(part => scope.split(' ').includes(part)))
}
const accessSeconds = 3600
const refreshSeconds = 30 * 86400

const loopback = (url: URL) => ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
const digest = (value: string) => createHash('sha256').update(value).digest()
const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url')
const secret = (prefix: string) => prefix + randomBytes(32).toString('base64url')

/** On only when LOCATIONQUEST_MCP=on. The address is the web origin, or a loopback one for the local checks. */
export function mcpConfig() {
  if (process.env.LOCATIONQUEST_MCP !== 'on') return undefined
  const value = process.env.LOCATIONQUEST_MCP_ORIGIN ?? webOrigin()
  if (!value) return undefined
  const url = new URL(value)
  if (url.origin !== value || !(url.protocol === 'https:' || (url.protocol === 'http:' && loopback(url)))) return undefined
  return { origin: url.origin, host: url.host, issuer: url.origin, resource: url.origin + '/mcp',
    metadata: url.origin + '/.well-known/oauth-protected-resource/mcp' }
}
export type McpConfig = NonNullable<ReturnType<typeof mcpConfig>>

/** The request must reach the address the server announces. Other hosts get 404, as when MCP is off. */
export function mcpForRequest(request: Request) {
  const config = mcpConfig()
  if (!config || request.headers.get('host') !== config.host) throw new HttpError(404, 'NOT_FOUND')
  return config
}

export function authorizationMetadata(config: McpConfig) {
  return {
    issuer: config.issuer,
    authorization_endpoint: config.origin + '/api/oauth/authorize',
    token_endpoint: config.origin + '/api/oauth/token',
    registration_endpoint: config.origin + '/api/oauth/register',
    revocation_endpoint: config.origin + '/api/oauth/revoke',
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [questReadScope, questJoinScope, personalScope],
  }
}

/** Redirect addresses are exact: HTTPS anywhere, plain HTTP only on this computer's loopback, no fragment. */
function redirectAddress(value: unknown) {
  if (typeof value !== 'string' || value.length > 300) return undefined
  try {
    const url = new URL(value)
    if (url.hash || url.username || url.password || !(url.protocol === 'https:' || (url.protocol === 'http:' && loopback(url)))) return undefined
    return url.href === value || url.href === value + '/' ? value : undefined
  } catch {
    return undefined
  }
}

/** RFC 7591 for public clients. */
export async function registerClient(body: unknown) {
  const input = typeof body === 'object' && body ? body as Record<string, unknown> : {}
  const name = typeof input.client_name === 'string' ? input.client_name.trim() : ''
  const redirects = Array.isArray(input.redirect_uris) ? input.redirect_uris.map(redirectAddress) : []
  if (!name || name.length > 100 || /[\u0000-\u001f]/u.test(name)) throw new HttpError(400, 'invalid_client_metadata')
  if (!redirects.length || redirects.length > 5 || redirects.some(value => !value)) throw new HttpError(400, 'invalid_redirect_uri')
  if (![undefined, 'none'].includes(input.token_endpoint_auth_method as string)) throw new HttpError(400, 'invalid_client_metadata')
  const clientId = 'lqc_' + randomBytes(24).toString('base64url')
  await db().query('SELECT mcp_register_client($1, $2, $3)', [clientId, name, redirects])
  return {
    client_id: clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: redirects,
    token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
  }
}

export type AuthorizationRequest = { clientId: string; clientName: string; redirectUri: string; state?: string; challenge: string; scope: string }

/**
 * Checks an authorization request. Until the client and its redirect address are known the answer is an error page (400);
 * after that, problems go back to the client's redirect address as OAuth errors.
 */
export async function readAuthorizationRequest(config: McpConfig, search: URLSearchParams):
  Promise<{ request: AuthorizationRequest } | { redirect: string }> {
  const one = (key: string) => search.getAll(key).length === 1 ? search.get(key)! : undefined
  const clientId = one('client_id'), redirectUri = one('redirect_uri')
  if (!clientId || !/^lqc_[A-Za-z0-9_-]{32}$/u.test(clientId) || !redirectUri) throw new HttpError(400, 'INVALID_CLIENT')
  const { rows: [client] } = await db().query<{ name: string }>(
    'SELECT client_name AS name FROM mcp_clients WHERE client_id = $1 AND $2 = ANY (redirect_uris)', [clientId, redirectUri])
  if (!client) throw new HttpError(400, 'INVALID_CLIENT')
  const state = one('state')
  const back = (error: string) => {
    const url = new URL(redirectUri)
    url.searchParams.set('error', error)
    if (state !== undefined) url.searchParams.set('state', state)
    return { redirect: url.href }
  }
  if (state !== undefined && state.length > 500) return back('invalid_request')
  if (one('response_type') !== 'code') return back('unsupported_response_type')
  const challenge = one('code_challenge')
  if (one('code_challenge_method') !== 'S256' || !challenge || !/^[A-Za-z0-9_-]{43}$/u.test(challenge)) return back('invalid_request')
  if (one('resource') !== config.resource) return back('invalid_target')
  const scope = participantScope(one('scope') ?? questReadScope)
  if (!scope) return back('invalid_scope')
  return { request: { clientId, clientName: client.name, redirectUri, state, challenge, scope } }
}

/** The participant's answer: a code for the client, or access_denied. */
export async function answerAuthorization(config: McpConfig, request: AuthorizationRequest, accountId: string, allow: boolean) {
  const url = new URL(request.redirectUri)
  if (allow) {
    const code = secret('lqo_')
    const { rows: [{ approved }] } = await db().query<{ approved: boolean }>(
      'SELECT mcp_approve($1, $2, $3, $4, $5, $6, $7) AS approved',
      [accountId, request.clientId, config.resource, request.scope, request.redirectUri, request.challenge, digest(code)])
    if (!approved) throw new HttpError(400, 'INVALID_CLIENT')
    url.searchParams.set('code', code)
  } else {
    url.searchParams.set('error', 'access_denied')
  }
  if (request.state !== undefined) url.searchParams.set('state', request.state)
  return url.href
}

const tokenError = (error: string) => Object.assign(new HttpError(400, error), { oauth: true })

/** The form body of the token and revocation endpoints. */
export async function readForm(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) throw tokenError('invalid_request')
  const text = await request.text()
  if (text.length > 4096) throw tokenError('invalid_request')
  return new URLSearchParams(text)
}

/** The token endpoint (authorization_code with PKCE, refresh_token with rotation). Form fields only, each at most once. */
export async function issueTokens(config: McpConfig, form: URLSearchParams) {
  const one = (key: string) => form.getAll(key).length === 1 ? form.get(key)! : undefined
  const clientId = one('client_id') ?? ''
  const resource = one('resource') ?? config.resource
  if (resource !== config.resource) throw tokenError('invalid_target')
  const access = secret('lqa_'), refresh = secret('lqr_')
  let scope: string | null
  if (one('grant_type') === 'authorization_code') {
    const code = one('code'), verifier = one('code_verifier'), redirect = one('redirect_uri')
    if (!code || !redirect || !verifier || !/^[A-Za-z0-9._~-]{43,128}$/u.test(verifier)) throw tokenError('invalid_request')
    ;({ rows: [{ scope }] } = await db().query<{ scope: string | null }>(
      'SELECT mcp_exchange_code($1, $2, $3, $4, $5, $6, $7, $8, $9) AS scope',
      [digest(code), clientId, redirect, challengeOf(verifier), resource, digest(access), digest(refresh), accessSeconds, refreshSeconds]))
  } else if (one('grant_type') === 'refresh_token') {
    const presented = one('refresh_token')
    if (!presented) throw tokenError('invalid_request')
    ;({ rows: [{ scope }] } = await db().query<{ scope: string | null }>(
      'SELECT mcp_refresh($1, $2, $3, $4, $5, $6, $7) AS scope',
      [digest(presented), clientId, resource, digest(access), digest(refresh), accessSeconds, refreshSeconds]))
  } else {
    throw tokenError('unsupported_grant_type')
  }
  if (!scope) throw tokenError('invalid_grant')
  return { access_token: access, token_type: 'Bearer', expires_in: accessSeconds, refresh_token: refresh, scope }
}

/** RFC 7009: an unknown token is not an error. */
export async function revokeToken(form: URLSearchParams) {
  const token = form.get('token'), clientId = form.get('client_id')
  if (!token || !clientId) throw tokenError('invalid_request')
  await db().query('SELECT mcp_revoke($1, $2)', [digest(token), clientId])
}

/** The account behind an access token for this resource. The token comes only from the Authorization header. */
export async function tokenAccount(config: McpConfig, request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~+/=-]{16,2048})$/iu)?.[1]
  if (!token) throw new HttpError(401, 'AUTH_REQUIRED')
  const { rows: [found] } = await db().query<{ accountId: string; scope: string; client: string }>(
    `SELECT token.account_id AS "accountId", token.scope, client.client_name AS client
     FROM mcp_token_account($1, $2) token JOIN mcp_clients client USING (client_id)`, [digest(token), config.resource])
  if (!found) throw new HttpError(401, 'INVALID_TOKEN')
  return found
}

/** The participant's connections, newest first, and ending one. */
export async function aiConnections(accountId: string) {
  const { rows } = await db().query<{ id: string; client: string; scope: string; createdAt: string }>(
    `SELECT g.grant_id AS id, c.client_name AS client, g.scope, g.created_at AS "createdAt"
     FROM mcp_grants g JOIN mcp_clients c USING (client_id)
     WHERE g.account_id = $1 AND g.revoked_at IS NULL ORDER BY g.created_at DESC LIMIT 20`, [accountId])
  return rows
}

export async function endAiConnection(accountId: string, grantId: string) {
  const { rows: [{ ended }] } = await db().query<{ ended: boolean }>('SELECT mcp_disconnect($1, $2) AS ended', [accountId, grantId])
  return ended
}
