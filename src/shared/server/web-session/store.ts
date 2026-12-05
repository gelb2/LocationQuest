import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { db, readNamed } from '../postgres'
import { webSignInConfig } from './config'

const sessionCookie = '__Host-lq-session'
const participantSeconds = 90 * 24 * 3600
const operatorSeconds = 3600
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const
const digest = (raw: string) => createHash('sha256').update(raw).digest()

export async function establishWebSession(issuer: string, subject: string, operator?: { acr: string; authenticatedAt: number }) {
  const token = randomBytes(32).toString('base64url')
  const seconds = operator ? operatorSeconds : participantSeconds
  const result = await db().query(
    `WITH expired AS (
       SELECT token_digest FROM participant_web_sessions
       WHERE issuer = $2 AND subject = $3 AND expires_at <= statement_timestamp() LIMIT 16
     ), removed AS (
       DELETE FROM participant_web_sessions WHERE token_digest IN (SELECT token_digest FROM expired)
     )
     INSERT INTO participant_web_sessions (token_digest, issuer, subject, account_id, expires_at, operator_acr, operator_authenticated_at)
     SELECT $1, issuer, subject, account_id, statement_timestamp() + make_interval(secs => $4), $5, to_timestamp($6)
     FROM participant_web_identities WHERE issuer = $2 AND subject = $3`,
    [digest(token), issuer, subject, seconds, operator?.acr ?? null, operator?.authenticatedAt ?? null],
  )
  if (result.rowCount !== 1) return false
  const jar = await cookies()
  jar.set(sessionCookie, token, { ...cookieOptions, maxAge: seconds })
  return true
}

/** Someone who keeps playing stays signed in. Without a nickname there is no other way back to the account. */
export async function extendWebSession() {
  const token = await readSessionToken()
  if (!token) return
  const { rowCount } = await db().query(
    `UPDATE participant_web_sessions SET expires_at = statement_timestamp() + make_interval(secs => $2)
     WHERE token_digest = $1 AND issuer = 'anonymous' AND expires_at > statement_timestamp()
       AND expires_at < statement_timestamp() + make_interval(secs => $2 - 86400)`, [digest(token), participantSeconds])
  if (rowCount) (await cookies()).set(sessionCookie, token, { ...cookieOptions, maxAge: participantSeconds })
}

async function readSessionToken() {
  const token = (await cookies()).get(sessionCookie)?.value
  return token && /^[A-Za-z0-9_-]{43}$/u.test(token) ? token : undefined
}

export async function readSessionDigest() {
  const token = await readSessionToken()
  return token ? digest(token) : undefined
}

export async function readWebActor() {
  const config = webSignInConfig()
  const token = await readSessionToken()
  if (!token) return undefined
  const { rows: [actor] } = await readNamed<{ accountId: string; operatorVerified: boolean }>(
    `SELECT identity.account_id AS "accountId",
       coalesce(session.operator_acr IN ('totp', $3) AND session.operator_authenticated_at > statement_timestamp() - interval '30 minutes', false)
         AS "operatorVerified"
     FROM participant_web_sessions session
     JOIN participant_web_identities identity USING (issuer, subject, account_id)
     WHERE session.token_digest = $1 AND session.issuer IN ('anonymous', $2) AND session.expires_at > statement_timestamp()`,
    [digest(token), config?.issuer ?? null, config?.operatorAcr ?? null],
  )
  return actor
}

export async function closeWebSession() {
  const token = await readSessionToken()
  if (token) {
    await db().query('DELETE FROM participant_web_sessions WHERE token_digest = $1', [digest(token)])
  }
  const jar = await cookies()
  jar.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 })
}
