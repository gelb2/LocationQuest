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
console.log(`도시별 지도 주소: 광주 장소 ${places}곳은 광주 지도, 서울 지점은 city=seoul로 엽니다.`)
