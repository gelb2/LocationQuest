import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// check_plan's answer as a handle a later call can name instead of sending numbers back: the course, the minutes asked, a hash of
// the plan the server worked out, and an end, signed with a key of the server's for the account that asked. Another account, an
// altered field or an ended handle is refused, so a handle copied into someone else's conversation does nothing (MCP 2026-07-28
// server-minted handles). [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)

const lifetimeSeconds = 30 * 60
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u

function key() {
  const value = process.env.LOCATIONQUEST_OFFER_KEY
  if (!value) throw new Error('Plan handles need the signing key')
  return createHmac('sha256', value).update('mcp-plan-handle').digest()
}

const signature = (accountId: string, courseId: string, minutes: number, digest: string, ends: number) =>
  createHmac('sha256', key()).update(['plan', 1, accountId, courseId, minutes, digest, ends].join(':')).digest('base64url')

/** The hash of what check_plan worked out. */
export const planDigest = (plan: unknown) => createHash('sha256').update(JSON.stringify(plan)).digest('base64url')

export function planHandle(accountId: string, courseId: string, minutes: number, digest: string, now = Date.now()) {
  const ends = Math.floor(now / 1000) + lifetimeSeconds
  return { plan: ['p1', courseId, minutes, ends, digest, signature(accountId, courseId, minutes, digest, ends)].join('.'),
    planExpiresAt: new Date(ends * 1000).toISOString() }
}

/** The handle's course, minutes and plan hash when it is this account's and has not ended. */
export function readPlanHandle(accountId: string, handle: string, now = Date.now()):
  { courseId: string; minutes: number; digest: string } | 'PLAN_INVALID' | 'PLAN_EXPIRED' {
  const [version, courseId, minutes, ends, digest, signed, ...extra] = handle.split('.')
  if (version !== 'p1' || extra.length || !uuid.test(courseId ?? '') || !/^\d{1,4}$/u.test(minutes ?? '') || !/^\d{10}$/u.test(ends ?? '')
    || !/^[A-Za-z0-9_-]{43}$/u.test(digest ?? '') || !/^[A-Za-z0-9_-]{43}$/u.test(signed ?? '')) return 'PLAN_INVALID'
  const expected = Buffer.from(signature(accountId, courseId, Number(minutes), digest, Number(ends)))
  if (!timingSafeEqual(expected, Buffer.from(signed))) return 'PLAN_INVALID'
  if (Number(ends) * 1000 <= now) return 'PLAN_EXPIRED'
  return { courseId, minutes: Number(minutes), digest }
}
