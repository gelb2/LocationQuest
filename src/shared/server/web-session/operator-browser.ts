// 정본: [최고관리자 계정](../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// A browser that has signed in to an operator account keeps a signed mark for that username. Its password tries are counted on their
// own, so someone else's wrong passwords do not use up the owner's. The mark signs nobody in: the password is still asked for.
import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

const markCookie = '__Host-lq-admin-browser'
const markSeconds = 180 * 24 * 3600

function signature(username: string, id: string, ends: string) {
  const value = process.env.LOCATIONQUEST_OFFER_KEY
  if (!value) throw new Error('Operator browser marks need the signing key')
  const key = createHmac('sha256', value).update('operator-browser').digest()
  return createHmac('sha256', key).update(['b1', username, id, ends].join(':')).digest('base64url')
}

/** The mark's id when this server made it for the username and it has not ended. */
export function readBrowserMark(username: string, mark: string | undefined, now = Date.now()) {
  const [, id, ends, signed] = /^b1\.([A-Za-z0-9_-]{22})\.(\d{10})\.([A-Za-z0-9_-]{43})$/u.exec(mark ?? '') ?? []
  if (!id || Number(ends) * 1000 <= now || !timingSafeEqual(Buffer.from(signature(username, id, ends)), Buffer.from(signed))) return undefined
  return id
}

export function makeBrowserMark(username: string, id: string, now = Date.now()) {
  const ends = String(Math.floor(now / 1000) + markSeconds)
  return ['b1', id, ends, signature(username, id, ends)].join('.')
}

export async function knownOperatorBrowser(username: string) {
  return readBrowserMark(username, (await cookies()).get(markCookie)?.value)
}

/** After a sign-in. A browser already known keeps its id, so signing in again does not start its count over. */
export async function rememberOperatorBrowser(username: string, known: string | undefined) {
  ;(await cookies()).set(markCookie, makeBrowserMark(username, known ?? randomBytes(16).toString('base64url')),
    { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: markSeconds })
}
