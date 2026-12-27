// npm run build:cloudflare — the worker's build in .open-next: the map, the game mode, the Next.js app with LQ_HOST=cloudflare, and the
// files the worker reads beside itself. Nothing is uploaded. 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { packWorkerMap } from '../scripts/pack-deploy.mjs'
import { besideWorker, staticKeeping, stuckFiles } from './keep.mjs'

const root = new URL('..', import.meta.url).pathname, at = (...path) => join(root, ...path)
const env = { ...process.env, LQ_HOST: 'cloudflare' }
// The build never takes a local server's or Vercel's settings into the worker.
for (const name of Object.keys(env)) if (/^(?:VERCEL|LOCATIONQUEST_|LQ_NEON_|DATABASE_URL$)/u.test(name)) delete env[name]
const run = (command, args, options) => execFileSync(command, args, { cwd: root, env, stdio: 'inherit', ...options })

const store = JSON.parse(readFileSync(at('map-store.json'), 'utf8')), storedCities = store.enabled ? store.cities : []
// 그리기 조건을 어긴 코드나 장면이 있으면 아무것도 굽기 전에 멈춘다.
run('npm', ['run', '-s', 'check:draw-rules'])
run('npm', ['run', '-s', 'check:draw-scene'])
run('npm', ['run', '-s', 'build:map'])
run('npm', ['run', '-s', 'build:game-mode'])
// 첫 로딩이 부르는 파일이 하나라도 없으면 여기서 멈춘다.
run('npm', ['run', '-s', 'check:launch-files'])
run('npx', ['opennextjs-cloudflare', 'build'])

const assets = at('.open-next/assets')
// The store's cities answer as files of the build, without the worker, except the single tile and building files: those go out inside one
// bundle a tile (keep.mjs). The bucket has the single files too, for a page opened before this deployment.
for (const city of storedCities) {
  const folder = join(assets, 'game-map/cities', city)
  // A tile left out of the bundles would be read from the bucket through the worker.
  const { tiles } = JSON.parse(readFileSync(join(folder, 'tiles/index.json'), 'utf8')), bundles = JSON.parse(readFileSync(join(folder, 'tiles/bundles.json'), 'utf8')).tiles
  const missing = Object.keys(tiles).filter(id => !bundles[id] || !statSync(join(folder, bundles[id]), { throwIfNoEntry: false }))
  if (missing.length) throw new Error(`${city} 조각 ${missing.length}개의 묶음이 없습니다: ${missing.slice(0, 5).join(', ')}`)
  for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    const path = join(file.parentPath, file.name)
    if (file.isFile() && !besideWorker(path.slice(folder.length + 1))) rmSync(path)
  }
}
const { files, plain, packed } = packWorkerMap(root)
console.log(`광주 지도 자료 ${files}개 ${(plain / 1e6).toFixed(1)}MB를 ${(packed / 1e6).toFixed(1)}MB로 줄여 올린다`)

// `cdn-cgi` is Cloudflare's own path: a request from outside never reaches these files, the worker's ASSETS binding does.
const inner = join(assets, 'cdn-cgi/_lq')
mkdirSync(inner, { recursive: true })
const [build] = readdirSync(at('.open-next/cache')).filter(name => !name.startsWith('__'))
cpSync(at('.open-next/cache', build), join(inner, 'pages'), { recursive: true })
const grid = await import(at('src/entities/quest/walk-grid.ts')).then(module => module.walkGrid)
const box = Buffer.alloc(20)
for (const [index, name] of ['west', 'north', 'columns', 'rows', 'cell'].entries()) box.writeUInt32LE(grid[name], index * 4)
writeFileSync(join(inner, 'walk-grid.bin'), Buffer.concat([box, gunzipSync(Buffer.from(grid.data, 'base64'))]))

// A file answers without the app, so it carries the headers the app would have put on it (next.config.mjs and src/proxy.ts).
const { default: config } = await import(at('next.config.mjs'))
const rules = await config.headers(), headersOf = source => Object.fromEntries(rules.filter(rule => rule.source === source).flatMap(rule => rule.headers).map(({ key, value }) => [key, value]))
const everyPage = headersOf('/:path*'), mapPage = { ...everyPage, ...headersOf('/game-map/:path*') }
const lines = headers => Object.entries(headers).map(([key, value]) => `  ${key}: ${value}`)
// Headers of every rule that matches a path are joined, so a later rule takes the earlier value off first.
const instead = headers => Object.keys(headers).filter(key => key in everyPage || key === 'Cache-Control').map(key => `  ! ${key}`).concat(lines(headers))
const blocks = [['/*', lines({ ...everyPage, 'Cache-Control': 'private, no-store' })],
  ['/_next/static/*', instead({ 'Cache-Control': 'public, max-age=31536000, immutable' })],
  ...staticKeeping.map(([path, keeping]) => [path, instead({ ...(path.split('/').length === 3 && headersOf(path.replace('*', ':path*'))), 'Cache-Control': keeping })])]
for (const [path, block] of blocks) if (block.some(line => line.length > 2000)) throw new Error(`${path} 머리글이 2,000자를 넘습니다`)
writeFileSync(join(assets, '_headers'), blocks.map(([path, block]) => [path, ...block].join('\n')).join('\n\n') + '\n')
writeFileSync(at('.open-next/site.json'), JSON.stringify({ everyPage, mapPage, storedCities }))

const sizes = readdirSync(assets, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => [join(entry.parentPath, entry.name), statSync(join(entry.parentPath, entry.name)).size])
const stuck = stuckFiles(sizes.map(([path]) => path.slice(assets.length)))
if (stuck.length) throw new Error(`이름에 해시가 없는데 다시 묻지 않는 파일 ${stuck.length}개: ${stuck.slice(0, 5).join(', ')} (cloudflare/keep.mjs)`)
const largest = sizes.reduce((best, each) => each[1] > best[1] ? each : best)
console.log(`정적 파일 ${sizes.length}개, 모두 ${(sizes.reduce((sum, [, size]) => sum + size, 0) / 1e6).toFixed(1)}MB, 가장 큰 파일 ${(largest[1] / 1e6).toFixed(1)}MB`)
// The free plan's limits for a worker's files.
if (sizes.length > 20_000 || largest[1] > 25 * 1024 * 1024) throw new Error(`무료 워커의 정적 파일 한도(20,000개, 파일마다 25MiB)를 넘습니다: ${largest[0]}`)
