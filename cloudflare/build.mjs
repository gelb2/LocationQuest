// npm run build:cloudflare — the worker's build in .open-next: the map, the game mode, the Next.js app with LQ_HOST=cloudflare, and the
// files the worker reads beside itself. Nothing is uploaded. 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const root = new URL('..', import.meta.url).pathname, at = (...path) => join(root, ...path)
const env = { ...process.env, LQ_HOST: 'cloudflare' }
// The build never takes a local server's or Vercel's settings into the worker.
for (const name of Object.keys(env)) if (/^(?:VERCEL|LOCATIONQUEST_|LQ_NEON_|DATABASE_URL$)/u.test(name)) delete env[name]
const run = (command, args, options) => execFileSync(command, args, { cwd: root, env, stdio: 'inherit', ...options })

const store = JSON.parse(readFileSync(at('map-store.json'), 'utf8')), storedCities = store.enabled ? store.cities : []
let plain = ''
try {
  plain = run('node', ['scripts/pack-deploy.mjs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  run('npm', ['run', '-s', 'build:map'])
} finally {
  run('node', ['scripts/pack-deploy.mjs', '--clean'])
}
run('npm', ['run', '-s', 'build:game-mode'])
run('npx', ['opennextjs-cloudflare', 'build'])

const assets = at('.open-next/assets')
// The store's cities are read from the bucket, and the plain copies of packed map layers stay out as on Vercel.
for (const city of storedCities) rmSync(join(assets, 'game-map/cities', city), { recursive: true, force: true })
for (const path of plain.split('\n').filter(Boolean)) rmSync(join(assets, path.replace('/game-map/public/', 'game-map/')))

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
  ['/game-map/*', instead(headersOf('/game-map/:path*'))], ['/game-mode/*', instead(headersOf('/game-mode/:path*'))]]
for (const [path, block] of blocks) if (block.some(line => line.length > 2000)) throw new Error(`${path} 머리글이 2,000자를 넘습니다`)
writeFileSync(join(assets, '_headers'), blocks.map(([path, block]) => [path, ...block].join('\n')).join('\n\n') + '\n')
writeFileSync(at('.open-next/site.json'), JSON.stringify({ everyPage, mapPage, storedCities }))

const sizes = readdirSync(assets, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => [join(entry.parentPath, entry.name), statSync(join(entry.parentPath, entry.name)).size])
const largest = sizes.reduce((best, each) => each[1] > best[1] ? each : best)
console.log(`정적 파일 ${sizes.length}개, 모두 ${(sizes.reduce((sum, [, size]) => sum + size, 0) / 1e6).toFixed(1)}MB, 가장 큰 파일 ${(largest[1] / 1e6).toFixed(1)}MB`)
// The free plan's limits for a worker's files.
if (sizes.length > 20_000 || largest[1] > 25 * 1024 * 1024) throw new Error(`무료 워커의 정적 파일 한도(20,000개, 파일마다 25MiB)를 넘습니다: ${largest[0]}`)
