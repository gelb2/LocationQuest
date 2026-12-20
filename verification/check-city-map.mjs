// The city a place's map opens in: every Gwangju place and course start opens the Gwangju map as before, a Seoul point opens
// `city=seoul`, and the web's city boxes match the map's settings. [도시별 지도 자료](../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { register } from 'node:module'

const src = new URL('../src/', import.meta.url).href
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) specifier = ${JSON.stringify(src)} + specifier.slice(2)
  if (/^(\\.\\.?\\/|file:)/.test(specifier) && !/\\.[a-z]+$/.test(specifier)) {
    try { return await next(specifier + '.ts', context) } catch { return next(specifier + '/index.ts', context) }
  }
  return next(specifier, context)
}`))
const { gameMapAt } = await import('../src/entities/quest/game-map.ts')
const { cityAt, cityIds } = await import('../src/shared/city/index.ts')

const folder = new URL('../db/places/', import.meta.url)
let places = 0
for (const file of readdirSync(folder).filter(name => name.endsWith('.json'))) {
  const area = JSON.parse(readFileSync(new URL(file, folder), 'utf8'))
  for (const place of area.places) {
    const spot = { latitude: place.latitude, longitude: place.longitude }
    assert.equal(cityAt(spot), 'gwangju', place.name)
    assert.ok(!gameMapAt(spot, { name: place.name }).includes('city='), place.name)
    places++
  }
  const [first] = area.places
  assert.ok(!gameMapAt({ latitude: first.latitude, longitude: first.longitude }, { run: area.course.runId }).includes('city='), file)
}

// N서울타워, and 남한산성 where the two cities' boxes overlap.
const tower = { latitude: 37.5512, longitude: 126.9882 }
assert.equal(cityAt(tower), 'seoul')
assert.equal(gameMapAt(tower, { name: 'N서울타워' }), '/game-map/index.html?city=seoul&view=3d&spot=37.5512%2C126.9882&name=N%EC%84%9C%EC%9A%B8%ED%83%80%EC%9B%8C')
assert.equal(gameMapAt(tower, { run: '00000000-0000-0000-0000-000000000000' }),
  '/game-map/index.html?city=seoul&view=3d&at=37.5512%2C126.9882&run=00000000-0000-0000-0000-000000000000')
assert.equal(cityAt({ latitude: 37.4786, longitude: 127.1835 }), 'gwangju')
// 남한산성 서문 is Gwangju's westernmost place there; every place of Seoul's lists, 송파·강동 included, is Seoul's.
assert.equal(cityAt({ latitude: 37.484648, longitude: 127.176041 }), 'gwangju')
for (const file of readdirSync(new URL('../db/places/seoul/', import.meta.url)).filter(name => name.endsWith('.json'))) {
  for (const place of JSON.parse(readFileSync(new URL('../db/places/seoul/' + file, import.meta.url), 'utf8')).places) assert.equal(cityAt(place), 'seoul', file + ' ' + place.name)
}
assert.equal(cityAt({ latitude: 35.1, longitude: 129.0 }), 'gwangju')

// The map's own settings, once the map carries them: the same cities, names and boxes.
const settings = new URL('../game-map/geodata/cities.json', import.meta.url)
const web = JSON.parse(readFileSync(new URL('../src/shared/city/cities.json', import.meta.url), 'utf8'))
if (existsSync(settings)) {
  const map = JSON.parse(readFileSync(settings, 'utf8'))
  assert.equal(map.default, 'gwangju')
  assert.deepEqual(Object.keys(map.cities).sort(), [...cityIds].sort())
  for (const city of cityIds) {
    const { title, fullName, bbox } = map.cities[city]
    assert.deepEqual({ title, fullName, bbox }, web[city], city)
  }
}
// The map store (Cloudflare R2): the setting reaches the proxy through the build. Off, there is no origin; on, Seoul's files go there.
const store = JSON.parse(readFileSync(new URL('../map-store.json', import.meta.url), 'utf8'))
const built = async (origin, vercel) => {
  if (origin) process.env.LQ_MAP_ORIGIN = origin
  else delete process.env.LQ_MAP_ORIGIN
  if (vercel) process.env.VERCEL = '1'
  else delete process.env.VERCEL
  const { env } = (await import(`../next.config.mjs?${origin ?? 'off'}-${vercel ?? ''}`)).default
  delete process.env.VERCEL
  return env
}
// A local build never takes the store; Vercel's takes it when the setting is on.
assert.equal((await built()).LQ_MAP_STORE, '')
assert.equal((await built(undefined, true)).LQ_MAP_STORE, store.enabled ? store.origin : '')
const on = await built('http://127.0.0.1:9/')
assert.equal(on.LQ_MAP_STORE, 'http://127.0.0.1:9')
assert.equal(on.LQ_MAP_CITIES, 'seoul')
assert.ok(JSON.parse(on.LQ_MAP_HEADERS)['Content-Security-Policy'].includes("connect-src 'self'"))

// The upload: content types and encodings, and which names count as hashed.
const { hashed, headersOf } = await import('../scripts/upload-map-store.mjs')
assert.deepEqual(headersOf('x/street-b16cfbc35264.json.gz'), { type: 'application/json', encoding: 'gzip', cache: 'public, max-age=31536000, immutable' })
assert.deepEqual(headersOf('x/tiles/index.json'), { type: 'application/json', encoding: undefined, cache: 'public, max-age=60' })
assert.deepEqual(headersOf('x/far/ground-62e77146ba26.webp').type, 'image/webp')
assert.ok(hashed('far/boxes-8dbfe782bbe6.bin') && !hashed('data/namsan/manifest.json') && !hashed('far/ground.json'))

// A dry run against a local origin that already holds the built files: every hashed file is passed over, every other would go up.
const output = new URL('../public/', import.meta.url)
if (existsSync(new URL('game-map/cities/seoul', output))) {
  const { createServer } = await import('node:http')
  const { statSync } = await import('node:fs')
  const server = createServer((request, response) => {
    try {
      const file = new URL('.' + decodeURIComponent(new URL(request.url, 'http://x').pathname), output)
      response.writeHead(200, { 'Content-Length': statSync(file).size }).end(request.method === 'HEAD' ? undefined : readFileSync(file))
    } catch { response.writeHead(404).end() }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    // Not the synchronous call: this process answers the script's requests meanwhile.
    const { execFile } = await import('node:child_process')
    const { promisify } = await import('node:util')
    const { stdout: said } = await promisify(execFile)('node', [new URL('../scripts/upload-map-store.mjs', import.meta.url).pathname, '--dry-run', '--origin', `http://127.0.0.1:${server.address().port}`],
      { encoding: 'utf8', env: { ...process.env, LQ_WRANGLER: '/nonexistent' } })
    const all = readdirSync(new URL('game-map/cities/seoul/', output), { recursive: true }).filter(name => statSync(new URL('game-map/cities/seoul/' + name, output)).isFile())
    const named = all.filter(name => hashed(name)).length
    assert.ok(said.includes(`파일 ${all.length}개 중 올림 ${all.length - named}, 이미 있음 ${named}, 실패 0`), said)

    // Real runs through a stand-in Wrangler: verification/check-map-store-upload.test.mjs.
  } finally {
    server.close()
  }
}
console.log(`도시별 지도 주소: 광주 장소 ${places}곳은 광주 지도, 서울 지점은 city=seoul로 엽니다. 지도 저장소 설정과 올리기 시험 실행을 확인했습니다.`)
