// 정본: [최고관리자 계정](../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// The operator site's own sign-in, apart from the participant's: its own cookie and its own table of sessions.
import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { db } from '../postgres'

const sessionCookie = '__Host-lq-admin'
/** A sign-in lasts 12 hours. Since 2026-12-06 the username and password alone open it; the authenticator step is not used. */
const sessionSeconds = 12 * 3600
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const
const digest = (raw: string) => createHash('sha256').update(raw).digest()

export type OperatorSession = { accountId: string; username: string; operatorVerified: boolean }

async function readToken() {
  const token = (await cookies()).get(sessionCookie)?.value
  return token && /^[A-Za-z0-9_-]{43}$/u.test(token) ? token : undefined
}

/** The password matched `hash`: a new session. */
export async function openOperatorSession(accountId: string, hash: string) {
  const token = randomBytes(32).toString('base64url')
  const { rows: [row] } = await db().query<{ opened: boolean }>('SELECT open_operator_session($1, $2, $3, $4) AS opened',
    [accountId, hash, digest(token), sessionSeconds])
  if (!row.opened) return false
  ;(await cookies()).set(sessionCookie, token, { ...cookieOptions, maxAge: sessionSeconds })
  return true
}

export async function readOperatorSession(): Promise<OperatorSession | undefined> {
  const token = await readToken()
  if (!token) return undefined
  // A live session is a verified operator: the 30-minute authenticator window (`verified`) is no longer asked for.
  const { rows: [row] } = await db().query<{ accountId: string; username: string }>(
    `SELECT account_id AS "accountId", username FROM read_operator_session($1)`, [digest(token)])
  return row && { ...row, operatorVerified: true }
}

export async function operatorSessionDigest() {
  const token = await readToken()
  return token ? digest(token) : undefined
}

export async function closeOperatorSession() {
  const token = await readToken()
  if (token) await db().query('SELECT close_operator_session($1)', [digest(token)])
  ;(await cookies()).set(sessionCookie, '', { ...cookieOptions, maxAge: 0 })
}
