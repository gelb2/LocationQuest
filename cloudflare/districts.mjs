// 정본: [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 자치구 화면과 지도의 행사 목록. 하루 한 번 만들어 R2에 올린 파일을 그대로 답한다. 앱 서버와 DB를 깨우지 않는다.
import { districtIds, tongues } from '../src/features/manage-sources/districts/words.mjs'

const pages = new Set(tongues.flatMap(tongue => [`/${tongue}/seoul`, ...districtIds.map(id => `/${tongue}/seoul/${id}`)]))
const lists = new Set(['/seoul-events/map.json', '/seoul-events/health.json', '/seoul-events/sitemap.xml', '/seoul-events/reader-directory.json', '/seoul-events/reader-index.json'])

/** 이 주소가 자치구 화면이면 저장소의 이름이나 옮겨 갈 주소를 준다. */
export function districtFile(pathname, languages = '') {
  if (pathname === '/seoul') {
    const wanted = languages.split(',').map(part => part.trim().slice(0, 2).toLowerCase()).find(short => tongues.includes(short))
    return { move: `/${wanted ?? 'en'}/seoul` }
  }
  const plain = pathname.replace(/\/$/u, '')
  if (pages.has(plain)) return plain === pathname ? { key: `districts${plain}.html`, page: true } : { move: plain }
  return lists.has(pathname) ? { key: 'districts' + pathname } : undefined
}

/** 방문자는 5분, Cloudflare는 되묻기로 새 판을 안다. */
const keeping = 'public, max-age=300'

export async function district(request, env, url, everyPage) {
  const file = districtFile(url.pathname, request.headers.get('accept-language') ?? '')
  if (!file) return undefined
  // 화면마다 자기 규칙을 문서 안에 적었다. 스타일과 스크립트가 문서에 들어 있어 앱의 규칙과 다르다.
  const headers = new Headers(everyPage)
  headers.delete('Content-Security-Policy')
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { ...Object.fromEntries(headers), Allow: 'GET, HEAD' } })
  if (file.move) {
    headers.set('Location', file.move + url.search); headers.set('Cache-Control', 'private, no-store')
    return new Response(null, { status: url.pathname === '/seoul' ? 302 : 301, headers })
  }
  // 바뀌었는지는 만든 이름표로만 묻는다. Cloudflare가 압축하면 이름표 앞에 W/가 붙어 온다.
  const known = request.headers.get('if-none-match')?.replace(/W\//gu, '')
  const found = await env.MAPS.get(file.key, known ? { onlyIf: new Headers({ 'if-none-match': known }) } : {})
  if (!found) {
    headers.set('Cache-Control', 'private, no-store')
    return new Response(null, { status: 404, headers })
  }
  found.writeHttpMetadata(headers)
  headers.set('Cache-Control', keeping)
  headers.set('ETag', found.httpEtag)
  headers.set('Last-Modified', found.uploaded.toUTCString())
  if (!('body' in found) || !found.body) return new Response(null, { status: 304, headers })
  if (request.method === 'HEAD') { await found.body.cancel(); return new Response(null, { headers }) }
  return new Response(found.body, { headers })
}
