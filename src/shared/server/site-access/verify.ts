import 'server-only'
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { HttpError } from '@/shared/http/response'
import { passwordMatches } from '../password'
import { db } from '../postgres'
import { networkOf } from '../request-limit'

export function requireAccessOrigin(request: Request) {
  const origin = URL.parse(request.headers.get('origin') ?? '')
  const site = request.headers.get('sec-fetch-site')
  if (!origin || origin.origin !== request.headers.get('origin') || origin.host !== request.headers.get('host') ||
      (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && !process.env.VERCEL)) ||
      (site !== null && site !== 'same-origin')) throw new HttpError(403, 'ORIGIN_DENIED')
}

function sourceNetwork(request: Request, key: string) {
  // Vercel이 붙인 접속 주소를 쓴다. 로컬에서는 모든 요청에 같은 시도 한도를 적용한다.
  const forwarded = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for') : null
  const address = forwarded?.split(',')[0].trim() ?? ''
  const network = isIP(address) ? networkOf(address) : 'unknown'
  return createHmac('sha256', key).update('site-access-network:' + network).digest()
}

export async function verifyAccessPassword(request: Request, password: string, key: string) {
  const network = sourceNetwork(request, key)
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [attempt] } = await client.query<{ version: number; hash: string | null; retryAfter: number }>(
      'SELECT version, password_hash AS hash, retry_after AS "retryAfter" FROM begin_site_access_attempt($1)', [network])
    if (!attempt) throw new Error('Site access settings are missing')
    const matched = attempt.hash !== null && await passwordMatches(password, attempt.hash)
    if (!matched && !attempt.retryAfter) await client.query('SELECT record_site_access_failure($1)', [network])
    await client.query('COMMIT')
    return { version: matched ? attempt.version : undefined, retryAfter: attempt.retryAfter }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
