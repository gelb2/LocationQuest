import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const accessCookie = '__Host-lq-access'
const seconds = 30 * 24 * 60 * 60
export const accessCookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: seconds } as const

function seal(key: string, payload: string) {
  return createHmac('sha256', key).update('site-access-cookie:' + payload).digest('base64url')
}

export function signAccessCookie(key: string, version: number, now = Date.now()) {
  const payload = version + '.' + (Math.floor(now / 1000) + seconds)
  return payload + '.' + seal(key, payload)
}

export function signedAccessVersion(key: string, token: string, now = Date.now()) {
  const match = /^(\d{1,10})\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/u.exec(token)
  if (!match) return undefined
  const [, version, expiry, signature] = match
  if (Number(version) < 1 || Number(expiry) <= Math.floor(now / 1000)) return undefined
  if (timingSafeEqual(Buffer.from(signature), Buffer.from(seal(key, version + '.' + expiry)))) return Number(version)
}
