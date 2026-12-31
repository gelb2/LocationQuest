// 정본: [지도 조각 전달](../../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, isAbsolute, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { besideWorker, mapFileKeeping, staticFileKeeping } from '../../cloudflare/keep.mjs'

const noStore = 'private, no-store'
const eventPath = '/seoul-events/map.json'
const icons = new Set(['/favicon.ico', '/icon.svg', '/apple-touch-icon.png', '/manifest.webmanifest',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-192.png', '/icon-maskable-512.png'])
const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
  json: 'application/json', webmanifest: 'application/manifest+json', wasm: 'application/wasm',
  bin: 'application/octet-stream', gz: 'application/gzip', glb: 'model/gltf-binary', ktx: 'image/ktx',
  webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', jpg: 'image/jpeg', png: 'image/png',
  woff2: 'font/woff2', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav',
}

const published = { v: 1, revision: 0, content: {} }
const visitor = new Map([
  ['/api/me/places', { places: [] }], ['/api/me/next', {}],
  ['/api/map/argos-copy', { v: 1, revision: 0, items: [], talks: [] }], ['/api/map/argos-course', published],
  ['/api/map/sights', published], ['/api/map/tours', published],
  ['/api/map/buildings/seoul/edits', { v: 1, city: 'seoul', revision: 0, edits: {} }],
])

function keeping(path) {
  if (path === eventPath || path.endsWith('.html')) return noStore
  const cityFile = /^\/game-map\/cities\/[a-z-]+\/(.+)$/.exec(path)?.[1]
  return cityFile && !besideWorker(cityFile) ? mapFileKeeping(path) : staticFileKeeping(path) ?? noStore
}

// URL 표준화 전에 확인해야 ..가 다른 공개 폴더로 넘어가지 않는다.
function publicPath(url) {
  let path
  try { path = decodeURIComponent(url.split('?', 1)[0]) } catch { return }
  if (path === '/') return '/game-map/home.html'
  if (visitor.has(path) || path === eventPath || icons.has(path)) return path
  if (path.length > 512 || !/^\/game-(map|mode)\/[\w./-]+$/.test(path)) return
  if (path.split('/').slice(1).some(name => !name || name.startsWith('.'))) return
  if (Object.hasOwn(types, extname(path).slice(1))) return path
}

function bytesFor(header, size) {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!range || (!range[1] && !range[2])) return
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  if (start <= end && end < size) return { start, end }
}

async function source(name, directory) {
  if ((await lstat(name)).isSymbolicLink()) throw new Error('Symbolic link')
  const canonical = await realpath(name)
  const stat = await lstat(canonical)
  if (directory ? !stat.isDirectory() : !stat.isFile()) throw new Error('Invalid source')
  return canonical
}

/** 정식 빌드의 공개 파일만 연다. 요청 본문·쿼리·요청자 정보는 저장하지 않는다. */
export async function serve(folder, { events } = {}) {
  const root = await source(resolve(folder), true)
  if (events !== undefined && (!isAbsolute(events) || extname(events) !== '.json')) throw new Error('Expected absolute events JSON path')
  const book = events && await source(events, false)
  const requests = []
  let host, closing
  const server = createServer(async (req, res) => {
    const path = req.headers.host === host && publicPath(req.url)
    const head = req.method === 'HEAD'
    const reply = (status, bytes, headers = {}) => {
      if (requests.length < 8192) requests.push({ path: path || '/[unavailable]', status, bytes: head ? 0 : bytes })
      res.writeHead(status, { 'Cache-Control': noStore, 'X-Content-Type-Options': 'nosniff',
        ...(status === 304 ? {} : { 'Content-Length': bytes }), ...headers })
    }
    const finish = (status, headers) => { reply(status, 0, headers); res.end() }
    let file
    try {
      if (req.method !== 'GET' && !head) return finish(405, { Allow: 'GET, HEAD' })
      if (!path) return finish(404)
      if (visitor.has(path) || (path === eventPath && !book)) {
        const text = JSON.stringify(visitor.get(path) ?? { events: [], places: [] })
        reply(200, Buffer.byteLength(text), { 'Content-Type': types.json })
        return res.end(head ? undefined : text)
      }
      const name = path === eventPath ? book : join(root, path)
      if (await realpath(name) !== name) return finish(404)
      file = await open(name, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      const info = await file.stat()
      if (!info.isFile()) return finish(404)
      const size = info.size, cache = keeping(path)
      // .gz는 지도에서 직접 풀기 때문에 Content-Encoding을 붙이지 않는다.
      const headers = { 'Content-Type': types[extname(path).slice(1)], 'Cache-Control': cache, 'Accept-Ranges': 'bytes' }
      if (cache !== noStore) {
        headers.ETag = '"' + size + '-' + info.mtimeMs + '"'
        const tags = req.headers['if-none-match']?.split(',').map(tag => tag.trim().replace(/^W\//, ''))
        if (tags?.includes('*') || tags?.includes(headers.ETag)) return finish(304, headers)
      }
      const range = !head && req.headers.range && (!req.headers['if-range'] || req.headers['if-range'] === headers.ETag)
      const slice = range && bytesFor(req.headers.range, size)
      if (range && !slice) return finish(416, { 'Content-Range': 'bytes */' + size })
      if (slice) headers['Content-Range'] = 'bytes ' + slice.start + '-' + slice.end + '/' + size
      reply(slice ? 206 : 200, slice ? slice.end - slice.start + 1 : size, headers)
      if (head || !size) return res.end()
      await pipeline(file.createReadStream(slice || {}), res)
    } catch (error) {
      if (res.headersSent) res.destroy()
      else finish(['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES'].includes(error.code) ? 404 : 500)
    } finally { await file?.close() }
  })
  await new Promise((done, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', done)
  })
  host = '127.0.0.1:' + server.address().port
  const close = () => closing ??= new Promise(done => { server.close(done); server.closeAllConnections() })
  return { origin: 'http://' + host, close, requests }
}
