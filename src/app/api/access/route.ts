import { NextResponse } from 'next/server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError } from '@/shared/http/response'
import { accessCookie, accessCookieOptions, signAccessCookie } from '@/shared/server/site-access/cookie'
import { requireAccessOrigin, verifyAccessPassword } from '@/shared/server/site-access/verify'
import { isAccessPassword } from '@/shared/site-access/contract'

export async function POST(request: Request) {
  try {
    requireAccessOrigin(request)
    const { password } = await parseJsonBody(request, 4096)
    if (!isAccessPassword(password)) throw new HttpError(400, 'INVALID_ACCESS_PASSWORD')
    const key = process.env.LOCATIONQUEST_OFFER_KEY
    if (!key) throw new Error('Site access needs the signing key')
    const { version, retryAfter } = await verifyAccessPassword(request, password, key)
    if (retryAfter) throw Object.assign(new HttpError(429, 'ACCESS_LOCKED'), { retryAfter })
    if (!version) throw new HttpError(401, 'WRONG_ACCESS_PASSWORD')

    const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } })
    response.cookies.set(accessCookie, signAccessCookie(key, version), accessCookieOptions)
    return response
  } catch (error) {
    return errorResponse(error)
  }
}
