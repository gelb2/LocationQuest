import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { HttpError, requireUuid } from '@/shared/http/response'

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

export function requireWriteOrigin(request: Request) {
  const config = localConfig()
  if (!config || request.headers.get('origin') !== config.origin ||
      request.headers.get('host') !== new URL(config.origin).host) {
    throw new HttpError(403, 'ORIGIN_DENIED')
  }
  return config
}

export async function openLocalSession(request: Request) {
  const config = requireWriteOrigin(request)
  const token = request.headers.get('authorization')
  if (!token || !same(token, 'Bearer ' + config.secret)) throw new HttpError(401, 'AUTH_REQUIRED')
  const body = config.account + '.' + (Math.floor(Date.now() / 1000) + sessionAge)
  const jar = await cookies()
  jar.set(sessionCookie, body + '.' + signature(config.secret, body), {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: sessionAge, secure: config.origin.startsWith('https:'),
  })
}

export async function closeLocalSession(request: Request) {
  const config = requireWriteOrigin(request)
  const jar = await cookies()
  jar.set(sessionCookie, '', {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0, secure: config.origin.startsWith('https:'),
  })
}

export async function readActor() {
  const config = localConfig()
  const value = (await cookies()).get(sessionCookie)?.value
  if (!config || !value) return undefined
  const [id, expiry, seal, extra] = value.split('.')
  if (extra !== undefined || id !== config.account || !/^\d{10}$/u.test(expiry ?? '') ||
      Number(expiry) <= Date.now() / 1000 || !seal || !same(seal, signature(config.secret, id + '.' + expiry))) return undefined
  return { accountId: id }
}

export async function requireActor() {
  const actor = await readActor()
  if (!actor) throw new HttpError(401, 'AUTH_REQUIRED')
  return actor
}

export async function hasRole(accountId: string, role: 'quest_reviewer' | 'place_admin') {
  const { db } = await import('./postgres')
  const { rows: [row] } = await db().query<{ allowed: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM account_roles WHERE account_id = $1 AND role = $2) AS allowed',
    [accountId, role],
  )
  return row.allowed
}
