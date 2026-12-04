import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { HttpError, requireUuid } from '@/shared/http/response'
import { operatorRoles, type OperatorRole } from '@/shared/operator-roles'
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

async function readLocalActor(config: NonNullable<ReturnType<typeof localConfig>>) {
  const value = (await cookies()).get(sessionCookie)?.value
  if (!value) return undefined
  const [id, expiry, seal, extra] = value.split('.')
  if (extra !== undefined || id !== config.account || !/^\d{10}$/u.test(expiry ?? '') ||
      Number(expiry) <= Date.now() / 1000 || !seal || !same(seal, signature(config.secret, id + '.' + expiry))) return undefined
  return { accountId: id, operatorVerified: true }
}

export async function readActor() {
  const host = (await headers()).get('host')
  const local = localConfig()
  if (local && host === new URL(local.origin).host) return readLocalActor(local)
  const origin = webOrigin()
  return origin && host === new URL(origin).host ? readWebActor() : undefined
}

export async function requireActor() {
  const actor = await readActor()
  if (!actor) throw new HttpError(401, 'AUTH_REQUIRED')
  return actor
}

export function requireOperatorVerification(actor: { operatorVerified: boolean }) {
  if (!actor.operatorVerified) throw new HttpError(403, 'OPERATOR_AUTH_REQUIRED')
}

export async function requireOperatorActor() {
  const actor = await requireActor()
  requireOperatorVerification(actor)
  return actor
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
