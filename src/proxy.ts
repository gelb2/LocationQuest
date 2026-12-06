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

// Pages rendered for each request. Any other path that reaches the proxy gets the not-found page, made ahead like the visitor home.
// The router matches the path as it comes: an escaped letter (`/%72anking`) or `/index` is not found either.
const rendered = /^\/(?:$|account(?:\/|$)|privacy$|location-terms$|ranking$|login$|signup$|chat$|runs\/|quests\/|places\/report$|check$|admin(?:\/|$))/u

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  // Only in place of `/`.
  if (pathname.startsWith('/visitor/')) return new NextResponse(null, { status: 404 })
  if (!rendered.test(pathname)) {
    // The not-found page cannot carry a nonce for each response either, and shows nothing from the request.
    const response = NextResponse.next()
    response.headers.set('Content-Security-Policy', policyFor("'self' 'unsafe-inline'", false))
    return response
  }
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

// Every page: not Next's files, the API, the map (`/game-map` itself as well), the MCP routes or a file with an extension, which
// next.config.mjs answers for. A page rendered for each request gets a nonce; a prerendered page cannot carry one, so `rendered`
// lists the pages that can.
export const config = { matcher: ['/((?!_next/|api/|game-map/|game-map$|mcp$|\\.well-known/|.*\\.[A-Za-z0-9]+$).*)'] }
