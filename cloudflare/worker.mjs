// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// The worker's entrance. Files of the build answer before this code runs (wrangler.jsonc `assets`). Here: map files the build
// does not carry, asked for by a page of an earlier deployment, from the R2 bucket; the map entrances, and everything else handed to the one AppServer, which runs the Next.js app.
import { DurableObject } from 'cloudflare:workers'
import app from '../.open-next/worker.js'
import site from '../.open-next/site.json'
import { assetLinks } from './asset-links.mjs'
import { district } from './districts.mjs'
import { freshPage } from './fresh-page.mjs'
import { mapFileKeeping } from './keep.mjs'
import { standaloneBlock } from './standalone.mjs'
import { mapEntry, mapPage, webStandaloneMode } from '../src/shared/server/map-entry.mjs'
import { mapStoreHeaders, mapStorePath } from '../src/shared/server/map-store/request.ts'
import { brandHead } from '../src/shared/server/share-card.mjs'
import { readVisit } from '../src/shared/server/visits/intake.mjs'
import { Visits } from '../src/shared/server/visits/store.mjs'

/**
 * The Next.js app in one Durable Object. A free worker may compute 10 ms a request, which a page rendered by React passes; a Durable
 * Object may compute 30 seconds on every plan. One object also keeps what one server kept before: database connections, the minute's
 * health answer, the visitors' pages (cloudflare/cache.mjs).
 * A second object of this class, `visits`, only counts visits, so a signal neither waits for the app nor wakes it. It is the same class
 * because a new one needs a Durable Object migration, and `wrangler rollback` does not go back past one.
 */
export class AppServer extends DurableObject {
  fetch(request) {
    return app.fetch(request, this.env, this.ctx)
  }

  get visits() { return this.counted ??= new Visits(this.ctx.storage.sql) }
  visit(seen) { return this.visits.visit(seen) }
  visitLimited(action) { this.visits.limited(action) }
  visitSummary(days) { return this.visits.summary(days) }
}

const near = { locationHint: 'apac' }
/** Until this moment this worker's copy drops signals: the day's writing is used up. */
let fullUntil = 0

async function visit(request, env, url) {
  const read = Date.now() < fullUntil ? { status: 204 }
    : await readVisit(request, { origin: url.origin, address: request.headers.get('cf-connecting-ip') ?? '', country: request.cf?.country })
  let status = read.status ?? 204
  if (read.seen) {
    const kept = await env.APP.get(env.APP.idFromName('visits'), near).visit(read.seen)
    if (kept === 'limited') status = 429
    if (kept === 'full') fullUntil = Date.now() + 600_000
  }
  return new Response(null, { status, headers: { ...site.everyPage, ...noStore } })
}

const storedMap = new RegExp(`^/game-map/cities/(?:${site.storedCities.join('|') || '(?!)'})/[\\w./-]+$`, 'u')
/** Folders of files only. A name that is not there is answered here, without waking the app. */
const files = /^\/(?:game-map|game-mode|_next\/static|maps|places|share)\/.+\.[a-z0-9]+$/u
/** Asked for by name, the map's own pages and the game mode's come here too (wrangler.jsonc `run_worker_first`). */
const mapScreens = new Set(['/game-map', '/game-map/index.html', '/game-map/home.html', '/game-map/explore.html', '/game-map/battle.html'])
const noStore = { 'Cache-Control': 'private, no-store' }

async function fromMapStore(request, env, pathname) {
  const sent = mapStoreHeaders(request.method, request.headers)
  if (!sent) return Response.json({ code: 'METHOD_NOT_ALLOWED' }, { status: 405, headers: { ...site.everyPage, ...noStore, Allow: 'GET, HEAD' } })
  const key = mapStorePath(pathname, env.LQ_MAP_EDITION ?? '').slice(1)
  const head = request.method === 'HEAD'
  // R2.head has no onlyIf. Ask R2 to apply exactly the same validators as a GET,
  // and never read or send the object when a conditional HEAD matches a new file.
  const metadataOnly = head && !sent.has('if-none-match') && !sent.has('if-modified-since')
  const found = metadataOnly ? await env.MAPS.head(key)
    : await env.MAPS.get(key, head ? { onlyIf: sent } : { onlyIf: sent, range: sent })
  const headers = new Headers({ ...site.mapPage, ...noStore })
  if (!found) return new Response(null, { status: 404, headers })
  found.writeHttpMetadata(headers)
  headers.set('Cache-Control', mapFileKeeping(pathname))
  headers.set('ETag', found.httpEtag)
  headers.set('Last-Modified', found.uploaded.toUTCString())
  headers.set('Accept-Ranges', 'bytes')
  // A file stored gzip-encoded goes out as it is stored.
  const encodeBody = headers.has('Content-Encoding') ? 'manual' : 'automatic'
  if (!metadataOnly && !('body' in found)) return new Response(null, { status: 304, headers })
  if (head) {
    await found.body?.cancel()
    headers.set('Content-Length', String(found.size))
    return new Response(null, { headers, encodeBody })
  }
  if (request.headers.has('range') && found.range && 'length' in found.range && found.range.length < found.size) {
    const { offset = 0, length } = found.range
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${found.size}`)
    return new Response(found.body, { status: 206, headers, encodeBody })
  }
  return new Response(found.body, { headers, encodeBody })
}

/** The request as the app may trust it: the caller's address from Cloudflare, not from a header the caller wrote. */
function trusted(request, url) {
  const headers = new Headers(request.headers)
  for (const name of ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-port', 'x-real-ip', 'forwarded']) headers.delete(name)
  const address = request.headers.get('cf-connecting-ip')
  if (address) headers.set('x-forwarded-for', address)
  headers.set('x-forwarded-proto', url.protocol.slice(0, -1))
  return new Request(request, { headers, redirect: 'manual' })
}

/** 지도 화면에 링크 미리보기를 넣는다. 한 모드 도메인은 이름과 아이콘도 바꾼다. 글의 언어는 요청마다 다르다. */
async function brandPage(request, response, mode) {
  if (response.status !== 200 || !(response.headers.get('content-type') ?? '').includes('text/html')) return response
  const headers = new Headers(response.headers)
  headers.append('Vary', 'Accept-Language')
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })
  const html = brandHead(await response.text(), { mode, url: new URL(request.url), acceptLanguage: request.headers.get('accept-language') })
  headers.delete('content-length')
  headers.delete('etag')
  return new Response(html, { status: 200, headers })
}

/** 주소만으로 묻는 아이콘. 아틀라스 도메인은 자기 그림을 준다. */
const rootIcons = new Set(['/favicon.ico', '/apple-touch-icon.png'])

export default {
  async fetch(request, env) {
    const url = new URL(request.url), { pathname } = url
    const hostMode = webStandaloneMode(url.hostname)
    const block = hostMode && standaloneBlock(hostMode, url)
    if (block === 'closed') return new Response(null, { status: 404, headers: { ...site.everyPage, ...noStore } })
    if (block === 'home') return Response.redirect(new URL('/', url).href, 302)
    if (hostMode && pathname === '/.well-known/assetlinks.json') {
      const links = assetLinks(hostMode)
      return links ? Response.json(links, { headers: site.everyPage })
        : new Response(null, { status: 404, headers: { ...site.everyPage, ...noStore } })
    }
    if (rootIcons.has(pathname)) return env.ASSETS.fetch(new Request(new URL(hostMode === 'explore' ? '/icons/atlas' + pathname : pathname, url), request))
    if (pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      // A one-mode host never opens the participant app. The map page keeps its own script at `/` on every host.
      const entry = mapEntry(url.searchParams, !hostMode && env.LOCATIONQUEST_FULL_GAME === 'on')
      if (entry) {
        url.pathname = entry
        const answer = freshPage(request, await env.ASSETS.fetch(new Request(url, request)))
        return brandPage(request, answer, hostMode)
      }
    }
    if (storedMap.test(pathname) && !pathname.includes('..')) return fromMapStore(request, env, pathname)
    if (mapScreens.has(pathname)) {
      const target = pathname === '/game-map' ? mapPage : pathname
      const answer = freshPage(request, await env.ASSETS.fetch(new Request(new URL(target, url), request)))
      return brandPage(request, answer, hostMode)
    }
    if (pathname === '/game-mode' || pathname === '/game-mode/index.html') return env.ASSETS.fetch(new Request(new URL('/game-mode/index.html', url), request))
    const listed = await district(request, env, url, site.everyPage)
    if (listed) return listed
    if (pathname === '/api/visits') return visit(request, env, url)
    // Next.js image conversion is off (next.config.mjs); OpenNext's own would spend the month's image allowance on anyone's request.
    const image = pathname === '/_next/image' || pathname.startsWith('/cdn-cgi/')
    if (image || (files.test(pathname) && !request.headers.get('accept')?.includes('text/html'))) return new Response(null, { status: 404, headers: { ...site.everyPage, ...noStore } })
    // Near the database in Singapore. The hint counts when the object is first made.
    const server = env.APP.get(env.APP.idFromName('app'), near)
    const answer = await server.fetch(trusted(request, url))
    if (!answer.headers.has('Vercel-CDN-Cache-Control')) return answer
    const response = new Response(answer.body, answer)
    response.headers.delete('Vercel-CDN-Cache-Control')
    return response
  },
}
