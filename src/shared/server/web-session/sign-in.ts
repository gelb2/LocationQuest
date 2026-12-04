import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import * as oidc from 'openid-client'
import { db } from '../postgres'
import { establishWebSession } from './store'
import type { WebSignInConfig } from './config'
import { returnPath } from './return-path'

const challengeCookie = '__Host-lq-signin'
const lifetime = 300
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' } as const

type Challenge = { state: string; nonce: string; verifier: string; issuedAt: number; expires: number; operator: boolean; next?: string; link?: string }
type SignInResult = { outcome: 'ok' | 'retry' | 'unlinked' | 'operator_ok' | 'operator_retry' | 'linked' | 'taken'; next?: string }

function sealChallenge(config: WebSignInConfig, challenge: Challenge) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', config.key, iv)
  cipher.setAAD(Buffer.from(config.callback))
  const body = Buffer.concat([cipher.update(JSON.stringify(challenge)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

function openChallenge(config: WebSignInConfig, sealed: string | undefined): Challenge | undefined {
  if (!sealed || sealed.length > 1024 || !/^[A-Za-z0-9_-]+$/u.test(sealed)) return undefined
  try {
    const bytes = Buffer.from(sealed, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', config.key, bytes.subarray(0, 12))
    decipher.setAAD(Buffer.from(config.callback))
    decipher.setAuthTag(bytes.subarray(12, 28))
    const result = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString())
    if (result.expires > Date.now()) return result
  } catch {
    // Invalid or expired browser state cannot initiate a provider exchange.
  }
  return undefined
}

function clientAuthentication(secret: string): oidc.ClientAuth {
  const basic = oidc.ClientSecretBasic(secret), post = oidc.ClientSecretPost(secret)
  return (server, client, body, headers) => {
    const methods = server.token_endpoint_auth_methods_supported
    return (methods && !methods.includes('client_secret_basic') ? post : basic)(server, client, body, headers)
  }
}

async function provider(config: WebSignInConfig) {
  const settings = await oidc.discovery(config.issuerUrl, config.clientId, config.clientSecret,
    clientAuthentication(config.clientSecret), { timeout: 5, execute: [oidc.enableNonRepudiationChecks] })
  const metadata = settings.serverMetadata()
  const endpoints = [metadata.authorization_endpoint, metadata.token_endpoint, metadata.jwks_uri]
  if (metadata.issuer !== config.issuer || endpoints.some(value => {
    if (!value) return true
    const url = new URL(value)
    return url.protocol !== 'https:' || url.username || url.password || url.hash
  })) {
    throw new Error('OIDC metadata is not usable')
  }
  return settings
}

export async function signInUrl(config: WebSignInConfig, operator: boolean, next?: string, link?: string) {
  const settings = await provider(config)
  const verifier = oidc.randomPKCECodeVerifier()
  const issuedAt = Date.now()
  const challenge = { state: oidc.randomState(), nonce: oidc.randomNonce(), verifier, issuedAt,
    expires: issuedAt + lifetime * 1000, operator, next, link }
  const location = oidc.buildAuthorizationUrl(settings, {
    scope: 'openid',
    redirect_uri: config.callback,
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    nonce: challenge.nonce,
    state: challenge.state,
    ...(operator && config.operatorAcr ? { acr_values: config.operatorAcr, max_age: '0' } : {}),
  })
  const jar = await cookies()
  jar.set(challengeCookie, sealChallenge(config, challenge), { ...cookieOptions, maxAge: lifetime })
  return location.href
}

export async function completeSignIn(config: WebSignInConfig, request: Request): Promise<SignInResult> {
  const jar = await cookies()
  const challenge = openChallenge(config, jar.get(challengeCookie)?.value)
  const params = new URL(request.url).searchParams
  if (!challenge || params.get('state') !== challenge.state) return { outcome: 'retry' }
  jar.set(challengeCookie, '', { ...cookieOptions, maxAge: 0 })
  if (params.has('error')) return { outcome: 'retry' }
  const callback = new URL(config.callback)
  callback.search = params.toString()
  const tokens = await oidc.authorizationCodeGrant(await provider(config), callback, {
    pkceCodeVerifier: challenge.verifier, expectedState: challenge.state, expectedNonce: challenge.nonce, idTokenExpected: true,
  })
  const identity = tokens.claims()
  if (!identity || typeof identity.sub !== 'string' || !identity.sub || identity.sub.length > 255) return { outcome: 'retry' }
  if (challenge.link) {
    const { rows: [result] } = await db().query<{ outcome: string }>(
      'SELECT link_sns($1, $2, $3, $4) AS outcome', [challenge.link, config.snsType, config.issuer, identity.sub],
    )
    return { outcome: result.outcome === 'linked' ? 'linked' : 'taken' }
  }
  if (!challenge.operator) {
    return await establishWebSession(config.issuer, identity.sub) ? { outcome: 'ok', next: returnPath(challenge.next) } : { outcome: 'unlinked' }
  }
  const now = Math.floor(Date.now() / 1000)
  const time = identity.auth_time
  const acr = config.operatorAcr
  if (!acr || identity.acr !== acr || typeof time !== 'number' || !Number.isSafeInteger(time) ||
    time < Math.floor(challenge.issuedAt / 1000) - 30 || time > now + 30) return { outcome: 'operator_retry' }
  return { outcome: await establishWebSession(config.issuer, identity.sub, { acr, authenticatedAt: time }) ? 'operator_ok' : 'unlinked' }
}
