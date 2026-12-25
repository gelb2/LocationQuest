import 'server-only'
import { createHmac } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { db } from './postgres'
import { noteLimited } from './visits'

/**
 * Requests allowed in one hour. `join`, `password`, `check`, `mcp_client`, `mcp_unauthorized` and `mcp_token` without a client are counted by
 * network, which a whole venue or carrier may share: 1,000 participants behind one address must not reach them. `password_name` counts
 * attempts at one nickname from anywhere. `checks` is for everyone together, because the photo storage bills each upload.
 * `mcp_document` (by network) and `mcp_documents` (everyone) count the times the server reads an AI app's own document.
 * [같은 통신망의 상한](../../../INFRASTRUCTURE-MIGRATION-CANON.md#같은-통신망의-상한)
 */
const limits = { join: 3000, password: 5000, password_name: 20, operator_new: 4, nickname: 60, accept: 200, photo: 600, place: 200, check: 2000, checks: 3000,
  mcp_read: 20, mcp_plan: 60, mcp_client: 300, mcp_document: 60, mcp_documents: 1000, mcp_token: 3000, mcp_unauthorized: 3000 } as const
/** Seconds each count lasts when not an hour: an AI host's tool calls are counted a minute at a time. [인가 서버](../../../USER-LLM-CANON.md#인가-서버) */
const windows: Partial<Record<keyof typeof limits, number>> = { mcp_read: 60, operator_new: 300 }

/** One IPv6 customer holds a whole /64, so only that part is counted. */
export function networkOf(address: string) {
  if (!address.includes(':') || /^::ffff:\d/iu.test(address)) return address.replace(/^::ffff:/iu, '')
  const [head, tail] = address.split('::').map(part => part ? part.split(':') : [])
  const groups = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head
  return groups.slice(0, 4).map(group => Number.parseInt(group, 16).toString(16)).join(':')
}

/** Counts by account when one is given, otherwise by network. The database keeps only a keyed hash of either. */
export async function limitRequests(action: keyof typeof limits, subject: string | Request) {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  if (!key) throw new Error('Request limits need the signing key')
  const caller = typeof subject === 'string' ? subject : networkOf(subject.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '')
  if (!caller) return
  const bucket = createHmac('sha256', key).update(`limit:${action}:${caller}`).digest()
  const { rows: [row] } = await db().query<{ used: number }>('SELECT count_request($1, $2) AS used', [bucket, windows[action] ?? 3600])
  if (row.used > limits[action]) {
    noteLimited(action)
    throw Object.assign(new HttpError(429, 'TOO_MANY_REQUESTS'), { retryAfter: windows[action] ?? 3600, first: row.used === limits[action] + 1 })
  }
}
