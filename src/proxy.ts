import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'

export function proxy(request: NextRequest) {
  const nonce = randomBytes(18).toString('base64')
  const operator = request.nextUrl.pathname.startsWith('/admin')
  const dev = process.env.NODE_ENV === 'development'
  const policy = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
    "connect-src 'self'",
    "img-src 'self' data: blob:",
    ...(operator ? [] : ["media-src 'self' blob:", "frame-src 'self'", "manifest-src 'self'", "worker-src 'self'", "style-src-attr 'unsafe-inline'"]),
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ')

  const forwarded = new Headers(request.headers)
  forwarded.set('Content-Security-Policy', policy)
  if (operator) forwarded.set('x-operator-page', request.nextUrl.pathname)
  const response = NextResponse.next({ request: { headers: forwarded } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

// Pages rendered for each request. A prerendered page cannot carry the nonce, so its scripts would not run.
export const config = { matcher: ['/', '/account/:path*', '/privacy', '/location-terms', '/ranking', '/runs/:path*', '/quests/:path*', '/places/report', '/check', '/admin/:path*'] }
