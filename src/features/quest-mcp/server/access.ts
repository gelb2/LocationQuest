import 'server-only'
import { HttpError } from '@/shared/http/response'
import { registeredWebAccount } from '@/shared/server/web-session/identity'

export const questReadScope = 'quest:read'

function loopbackUrl(value: string | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.search || url.hash) return undefined
    return url
  } catch {
    return undefined
  }
}

export function mcpLabConfig() {
  if (process.env.VERCEL || process.env.LOCATIONQUEST_MCP_LAB !== '1') return undefined
  const origin = loopbackUrl(process.env.LOCATIONQUEST_MCP_ORIGIN)
  const issuer = loopbackUrl(process.env.LOCATIONQUEST_MCP_ISSUER)
  const introspection = loopbackUrl(process.env.LOCATIONQUEST_MCP_INTROSPECTION_URL)
  const client = process.env.LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_ID
  const secret = process.env.LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET
  if (!origin || origin.pathname !== '/' || !issuer || issuer.pathname !== '/' ||
      !introspection || issuer.origin !== introspection.origin ||
      !client || !/^[A-Za-z0-9._~-]{1,100}$/u.test(client) ||
      !secret || !/^[A-Za-z0-9._~-]{32,256}$/u.test(secret)) return undefined
  return {
    host: origin.host, origin: origin.origin, issuer: issuer.origin, introspection: introspection.href,
    resource: origin.origin + '/mcp',
    metadata: origin.origin + '/.well-known/oauth-protected-resource/mcp',
    authorization: 'Basic ' + Buffer.from(client + ':' + secret).toString('base64'),
  }
}

type LabConfig = NonNullable<ReturnType<typeof mcpLabConfig>>
type TokenClaims = { active?: unknown; iss?: unknown; aud?: unknown; exp?: unknown; scope?: unknown; sub?: unknown }

export function labForRequest(request: Request) {
  const config = mcpLabConfig()
  if (!config || config.host !== request.headers.get('host')) throw new HttpError(404, 'NOT_FOUND')
  const origin = request.headers.get('origin')
  if (origin && origin !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
  return config
}

export function challenge(config: LabConfig, error?: 'insufficient_scope' | 'invalid_token') {
  return [
    `Bearer resource_metadata="${config.metadata}"`,
    `scope="${questReadScope}"`,
    error ? `error="${error}"` : '',
  ].filter(Boolean).join(', ')
}

export async function mcpActor(request: Request, config: LabConfig) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~+\/=-]{16,2048})$/iu)?.[1]
  if (!token) throw new HttpError(401, 'AUTH_REQUIRED')
  let claims: TokenClaims | null
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(2000)])
    const response = await fetch(config.introspection, {
      method: 'POST',
      headers: { Authorization: config.authorization, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, token_type_hint: 'access_token' }),
      cache: 'no-store', redirect: 'error', signal,
    })
    if (!response.ok) throw new Error('Introspection service unavailable')
    claims = await response.json()
  } catch {
    throw new HttpError(503, 'MCP_AUTH_UNAVAILABLE')
  }
  const intended = claims?.aud === config.resource ||
    (Array.isArray(claims?.aud) && claims.aud.includes(config.resource))
  if (!claims || claims.active !== true || claims.iss !== config.issuer || !intended ||
      typeof claims.exp !== 'number' || !Number.isSafeInteger(claims.exp) || claims.exp <= Date.now() / 1000 ||
      typeof claims.sub !== 'string' || !/^[^\u0000\uD800-\uDFFF]{1,255}$/u.test(claims.sub)) {
    throw new HttpError(401, 'INVALID_TOKEN')
  }
  if (typeof claims.scope !== 'string' || !claims.scope.split(/\s+/u).includes(questReadScope)) {
    throw new HttpError(403, 'INSUFFICIENT_SCOPE')
  }
  const account = await registeredWebAccount(config.issuer, claims.sub)
  if (!account) throw new HttpError(401, 'INVALID_TOKEN')
  return account
}
