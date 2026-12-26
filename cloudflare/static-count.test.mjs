// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// 빌드 없이 저장소의 원본으로 워커 정적 파일 수를 센다. 무료 한도는 20,000개이고 빌드(build.mjs)가 넘으면 멈춘다.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import test from 'node:test'
import { besideWorker } from './keep.mjs'

const root = new URL('..', import.meta.url).pathname
const filesOf = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
/** 빌드가 만드는 파일(지도·게임의 코드와 그림, Next.js, 먼 땅의 압축 그림)의 몫. 2026-12-26 배포본에서 1,000개가 안 됐다. */
const built = 2000

test('배포하는 정적 파일은 15,000개 안이다', () => {
  const cities = JSON.parse(readFileSync(join(root, 'map-store.json'), 'utf8')).cities
  const map = filesOf(join(root, 'game-map/public'))
  // public 의 game-map 과 game-mode 는 빌드가 만든 것이다. 원본으로 이미 센다.
  const other = map.filter(path => !path.startsWith('cities/')).length + filesOf(join(root, 'public')).filter(path => !/^game-(?:map|mode)\//u.test(path)).length + filesOf(join(root, 'game-mode/public')).length
  let store = 0
  for (const city of cities) {
    const folder = join(root, 'game-map/public/cities', city), tiles = Object.keys(JSON.parse(readFileSync(join(folder, 'tiles/index.json'), 'utf8')).tiles)
    // 조각마다 묶음 하나와 묶음 목록 하나.
    store += map.filter(path => path.startsWith(`cities/${city}/`) && besideWorker(path.slice(`cities/${city}/`.length))).length + tiles.length + 1
  }
  const all = other + store + built
  console.log(`정적 파일 어림 ${all}개(서울 ${store}개)`)
  assert.ok(all < 15_000, `${all}개`)
})

test('건물 설정 조각은 모두 지도 조각의 것이라 묶음에 든다', () => {
  const folder = join(root, 'game-map/public/cities/seoul'), index = JSON.parse(readFileSync(join(folder, 'tiles/index.json'), 'utf8'))
  const settings = JSON.parse(readFileSync(join(folder, 'buildings/current.json'), 'utf8')).tiles
  assert.deepEqual(Object.keys(settings).filter(id => !index.tiles[id]), [])
})
