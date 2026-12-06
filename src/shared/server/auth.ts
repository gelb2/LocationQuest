import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { cache } from 'react'
import { HttpError, requireUuid } from '@/shared/http/response'
import { operatorRoles, type OperatorRole } from '@/shared/operator-roles'
import { readOperatorSession } from './web-session/operator-store'
import { webOrigin } from './web-session/origin'
import { readWebActor } from './web-session/store'

const sessionCookie = 'lq_session'
const sessionAge = 3600

function localConfig() {
  const origin = process.env.LOCATIONQUEST_LOCAL_ORIGIN
  const secret = process.env.LOCATIONQUEST_LOCAL_SECRET
  const account = process.env.LOCATIONQUEST_LOCAL_ACCOUNT
  if (!origin || !secret || Buffer.byteLength(secret) < 32 || !account || process.env.VERCEL) return undefined
  const url = new URL(origin)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.origin !== origin) return undefined
  return { origin, secret, account: requireUuid(account) }
}

function signature(secret: string, body: string) {
  return createHmac('sha256', secret).update(body).digest('hex')
}

function same(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function matchesOrigin(request: Request, expected?: string) {
  const fetchSite = request.headers.get('sec-fetch-site')
  return expected && request.headers.get('origin') === expected &&
    request.headers.get('host') === new URL(expected).host && (fetchSite === null || fetchSite === 'same-origin')
}

export function requireWriteOrigin(request: Request) {
  if (!matchesOrigin(request, localConfig()?.origin) && !matchesOrigin(request, webOrigin())) {
    throw new HttpError(403, 'ORIGIN_DENIED')
  }
}

export function requireWebOrigin(request: Request) {
  if (!matchesOrigin(request, webOrigin())) throw new HttpError(403, 'ORIGIN_DENIED')
}

export async function openLocalSession(request: Request) {
  const config = localConfig()
  if (!config || !matchesOrigin(request, config.origin)) throw new HttpError(403, 'ORIGIN_DENIED')
  const token = request.headers.get('authorization')
  if (!token || !same(token, 'Bearer ' + config.secret)) throw new HttpError(401, 'AUTH_REQUIRED')
  const body = config.account + '.' + (Math.floor(Date.now() / 1000) + sessionAge)
  const jar = await cookies()
  jar.set(sessionCookie, body + '.' + signature(config.secret, body), {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: sessionAge, secure: config.origin.startsWith('https:'),
  })
}

export async function closeLocalSession(request: Request) {
  const config = localConfig()
  if (!config || !matchesOrigin(request, config.origin)) throw new HttpError(403, 'ORIGIN_DENIED')
  const jar = await cookies()
  jar.set(sessionCookie, '', {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0, secure: config.origin.startsWith('https:'),
  })
}

/** The loopback test sign-in stands for a participant and for a verified operator at once. */
async function readLocalAccount(config: NonNullable<ReturnType<typeof localConfig>>) {
  const value = (await cookies()).get(sessionCookie)?.value
  if (!value) return undefined
  const [id, expiry, seal, extra] = value.split('.')
  if (extra !== undefined || id !== config.account || !/^\d{10}$/u.test(expiry ?? '') ||
      Number(expiry) <= Date.now() / 1000 || !seal || !same(seal, signature(config.secret, id + '.' + expiry))) return undefined
  return id
}

/** One row for each operator page, kept for a year. */
const recordAccess = cache(async (accountId: string, page: string, network: string) => {
  const { db } = await import('./postgres')
  await db().query('INSERT INTO operator_access (account_id, page, network) VALUES ($1, $2, $3)', [accountId, page.slice(0, 200), network.slice(0, 64)])
})

/** The participant signed in on this browser. Operator accounts never have one. */
export async function readActor(): Promise<{ accountId: string } | undefined> {
  const host = (await headers()).get('host')
  const local = localConfig(), origin = webOrigin()
  if (local && host === new URL(local.origin).host) {
    const accountId = await readLocalAccount(local)
    return accountId ? { accountId } : undefined
  }
  if (!origin || host !== new URL(origin).host) return undefined
  const actor = await readWebActor()
  return actor && { accountId: actor.accountId }
}

export type Operator = { accountId: string; operatorVerified: boolean; username?: string; enrolled?: boolean }

/**
 * The operator signed in at /admin/login: the operator site's own cookie and table, never the participant's sign-in. `operatorVerified` is
 * true for 30 minutes after an authenticator code. A verified operator's page view is recorded.
 * [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
 */
export async function readOperator(): Promise<Operator | undefined> {
  const sent = await headers(), host = sent.get('host'), page = sent.get('x-operator-page')
  const local = localConfig(), origin = webOrigin()
  let operator: Operator | undefined
  if (local && host === new URL(local.origin).host) {
    const accountId = await readLocalAccount(local)
    operator = accountId ? { accountId, operatorVerified: true } : undefined
  } else if (origin && host === new URL(origin).host) {
    operator = await readOperatorSession()
  }
  if (page && operator?.operatorVerified) await recordAccess(operator.accountId, page, sent.get('x-forwarded-for')?.split(',')[0].trim() ?? '')
  return operator
}

/**
 * True when the page is served at the web origin. The visitor home made ahead of requests has no Host header; the proxy sends
 * only requests for the web origin there. [방문자 첫 화면](../../../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
 */
export async function atWebOrigin() {
  const origin = webOrigin(), host = (await headers()).get('host')
  return Boolean(origin) && (host === null || host === new URL(origin!).host)
}

export async function requireActor() {
  const actor = await readActor()
  if (!actor) throw new HttpError(401, 'AUTH_REQUIRED')
  return actor
}

/** A verified operator, or 401 without an operator sign-in and 403 when the authenticator code is older than 30 minutes. */
export async function requireOperatorActor() {
  const operator = await readOperator()
  if (!operator) throw new HttpError(401, 'AUTH_REQUIRED')
  if (!operator.operatorVerified) throw new HttpError(403, 'OPERATOR_AUTH_REQUIRED')
  return operator
}

export async function hasRole(accountId: string, role: OperatorRole) {
  const { db } = await import('./postgres')
  const { rows: [row] } = await db().query<{ allowed: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM account_roles WHERE account_id = $1 AND role = $2) AS allowed',
    [accountId, role],
  )
  return row.allowed
}

export async function readOperatorRoles(accountId: string) {
  const { db } = await import('./postgres')
  const { rows } = await db().query<{ role: OperatorRole }>(
    'SELECT role FROM account_roles WHERE account_id = $1 AND role = ANY($2::text[]) ORDER BY role',
    [accountId, operatorRoles],
  )
  return rows.map(row => row.role)
}
