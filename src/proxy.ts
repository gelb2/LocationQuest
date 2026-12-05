import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { webOrigin } from '@/shared/server/web-session/origin'

// `/` at the web origin without a session cookie and without the query the home reads is the visitor home made ahead.
// The proxy marks the request and next.config.mjs rewrites what it marked. [방문자 첫 화면](../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
const visitorMark = 'x-lq-visitor-home'
// One page per deployment. A local server that starts again makes its own, so a page made from an earlier database is not served.
const edition = process.env.VERCEL_DEPLOYMENT_ID?.replace(/[^\w-]/gu, '').slice(0, 64) || randomBytes(6).toString('hex')
const sessionCookies = ['__Host-lq-session', 'lq_session']
const homeQuery = ['signin', 'next', 'region']

function policyFor(scripts: string, operator: boolean) {
  const dev = process.env.NODE_ENV === 'development'
  return [
    "default-src 'none'",
    `script-src ${scripts}${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
    "connect-src 'self'",
    "img-src 'self' data: blob:",
    ...(operator ? [] : ["media-src 'self' blob:", "frame-src 'self'", "manifest-src 'self'", "worker-src 'self'", "style-src-attr 'unsafe-inline'"]),
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ')
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  // Only in place of `/`.
  if (pathname.startsWith('/visitor/')) return new NextResponse(null, { status: 404 })
  const origin = webOrigin()
  const forwarded = new Headers(request.headers)
  forwarded.delete(visitorMark)
  if (pathname === '/' && origin && request.headers.get('host') === new URL(origin).host &&
      !sessionCookies.some(name => request.cookies.has(name)) && !homeQuery.some(key => searchParams.has(key))) {
    // A page made ahead cannot carry a nonce for each response. It shows nothing from the request.
    forwarded.set(visitorMark, edition)
    const response = NextResponse.next({ request: { headers: forwarded } })
    response.headers.set('Content-Security-Policy', policyFor("'self' 'unsafe-inline'", false))
    return response
  }

  const nonce = randomBytes(18).toString('base64')
  const operator = pathname.startsWith('/admin')
  const policy = policyFor(`'self' 'nonce-${nonce}' 'strict-dynamic'`, operator)
  forwarded.set('Content-Security-Policy', policy)
  if (operator) forwarded.set('x-operator-page', pathname)
  const response = NextResponse.next({ request: { headers: forwarded } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

// Pages rendered for each request, and the visitor home. A prerendered page cannot carry the nonce, so its scripts would not run.
export const config = { matcher: ['/', '/visitor/:path*', '/account/:path*', '/privacy', '/location-terms', '/ranking', '/runs/:path*', '/quests/:path*', '/places/report', '/check', '/admin/:path*'] }
