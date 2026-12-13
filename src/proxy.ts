import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { accessCookie, signedAccessVersion } from '@/shared/server/site-access/cookie'
import { currentAccessVersion } from '@/shared/server/site-access/version'
import { mapStoreHeaders, mapStorePath } from '@/shared/server/map-store/request'
import { accessReturnPath } from '@/shared/site-access/contract'
import { webOrigin } from '@/shared/server/web-session/origin'
import { fullGame } from '@/shared/service'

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
const rendered = /^\/(?:$|account(?:\/|$)|privacy$|location-terms$|ranking$|login$|signup$|chat$|runs\/|quests\/|places\/report$|check$|access$|admin(?:\/|$))/u

// Screens paused with the game (src/shared/service.ts). They answer with the not-found page, which cannot carry a nonce either.
const paused = /^\/(?:signup|login|ranking|chat|check|account\/join|quests\/[^/]+)$/u

const publicEndpoints = new Set([
  '/access', '/api/access', '/api/health', '/favicon.ico', '/icon.svg', '/mcp', '/mcp/operator',
  '/api/oauth/authorize', '/api/oauth/consent', '/api/oauth/register', '/api/oauth/revoke', '/api/oauth/token',
])
const publicFiles = /^\/(?:_next\/static|\.well-known)\//u
const resource = /^\/(?:api|game-map|_next)(?:\/|$)|\.[^/]+$/u

function noStore(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Vercel-CDN-Cache-Control', 'private, no-store')
  return response
}

// With the map store on (map-store.json), another city's map files come from Cloudflare R2. The proxy fetches them after the access
// check, with the map's own headers (next.config.mjs): `next start` drops the config's headers on a rewrite to another origin. Vercel keeps
// what it fetched, a file named by its content a year and a list or manifest a minute; the browser keeps nothing.
// [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
const mapStore = process.env.LQ_MAP_STORE ?? ''
const mapEdition = process.env.LQ_MAP_EDITION ?? ''
const storedMap = new RegExp(`^/game-map/cities/(?:${(process.env.LQ_MAP_CITIES ?? '').split(' ').filter(Boolean).join('|') || '(?!)'})/[\\w./-]+$`, 'u')
const mapHeaders: Record<string, string> = JSON.parse(process.env.LQ_MAP_HEADERS ?? '{}')

function fromMapStore(request: NextRequest, pathname: string) {
  const sent = mapStoreHeaders(request.method, request.headers)
  if (!sent) return noStore(NextResponse.json({ code: 'METHOD_NOT_ALLOWED' }, { status: 405, headers: { Allow: 'GET, HEAD' } }))
  const response = NextResponse.rewrite(new URL(mapStore + mapStorePath(pathname, mapEdition)), { request: { headers: sent } })
  for (const [key, value] of Object.entries(mapHeaders)) response.headers.set(key, value)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('x-vercel-enable-rewrite-caching', '1')
  response.headers.set('Vercel-CDN-Cache-Control', /-[0-9a-f]{12}\.[a-z0-9.]+$/u.test(pathname) ? 'max-age=31536000, immutable' : 'max-age=60')
  return response
}

async function hasAccess(request: NextRequest) {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  const token = request.cookies.get(accessCookie)?.value
  if (!key || !token) return false
  const version = signedAccessVersion(key, token)
  if (!version) return false
  try {
    return version === await currentAccessVersion()
  } catch {
    return false
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  const covered = !publicEndpoints.has(pathname) && !publicFiles.test(pathname)
  if (covered && !await hasAccess(request)) {
    if (resource.test(pathname) || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return noStore(NextResponse.json({ code: 'SITE_ACCESS_REQUIRED' }, { status: 401 }))
    }
    const destination = request.nextUrl.clone()
    destination.pathname = '/access'
    destination.search = ''
    const original = request.nextUrl.clone()
    if (searchParams.has('_rsc')) original.searchParams.delete('_rsc')
    destination.searchParams.set('next', accessReturnPath(pathname + original.search))
    return noStore(NextResponse.redirect(destination))
  }

  if (mapStore && storedMap.test(pathname) && !pathname.includes('..')) return fromMapStore(request, pathname)
  // Only in place of `/`.
  if (pathname.startsWith('/visitor/')) return noStore(new NextResponse(null, { status: 404 }))
  if (!rendered.test(pathname) || (paused.test(pathname) && !fullGame())) {
    const response = NextResponse.next()
    if (covered) noStore(response)
    if (covered && !resource.test(pathname)) {
      // The not-found page cannot carry a nonce for each response.
      response.headers.set('Content-Security-Policy', policyFor("'self' 'unsafe-inline'", false))
    }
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
    return noStore(response)
  }

  const nonce = randomBytes(18).toString('base64')
  const operator = pathname.startsWith('/admin')
  const policy = policyFor(`'self' 'nonce-${nonce}' 'strict-dynamic'`, operator)
  forwarded.set('Content-Security-Policy', policy)
  if (operator) forwarded.set('x-operator-page', pathname)
  const response = NextResponse.next({ request: { headers: forwarded } })
  response.headers.set('Content-Security-Policy', policy)
  return noStore(response)
}

// Next.js가 화면·API·파일을 보내기 전에 접근 쿠키를 확인한다.
export const config = { matcher: '/:path*' }
