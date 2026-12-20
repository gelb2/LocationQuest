// Course drafts must time walks as the registered courses do. SOURCE-PIPELINE-CANON.md#코스-초안
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { register } from 'node:module'

// The app imports without file extensions. Node needs them.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (/^\\.\\.?\\//.test(specifier) && !/\\.[a-z]+$/.test(specifier)) return next(specifier + '.ts', context)
  return next(specifier, context)
}`))
const root = new URL('..', import.meta.url)
const listed = Object.fromEntries(readFileSync(new URL('db/places/sources.csv', root), 'utf8').trim().split('\n').slice(1)
  .map(line => [line.split(',')[0], line.split(',').at(-1)]))
const header = readFileSync(new URL('src/entities/quest/walk-grid.ts', root), 'utf8').split('\n', 5).join('\n')
for (const [, file, digest] of header.matchAll(/^\/\/ (\S+) SHA-256 ([0-9a-f]{64})$/gmu)) {
  assert.equal(digest, listed[file], `walk-grid.ts를 만든 ${file}이 자료 목록과 다릅니다. python3 src/features/manage-sources/build_walk_grid.py를 다시 실행하세요.`)
}
const { missionSeconds, walkGridReady } = await import(new URL('src/entities/quest/walk.ts', root).href)
await walkGridReady()

let legs = 0, same = 0, worst = 0
for (const file of readdirSync(new URL('db/places/', root)).filter(name => /^(gyeongan|gyeongan-stops|walk-.+)\.json$/u.test(name))) {
  const { places } = JSON.parse(readFileSync(new URL('db/places/' + file, root), 'utf8'))
  const seconds = missionSeconds(places)
  assert.equal(seconds[0], 780, file)
  places.slice(1).forEach((place, index) => {
    const gap = Math.abs(seconds[index + 1] - place.durationSeconds)
    legs++
    same += gap === 0
    worst = Math.max(worst, gap)
  })
}
assert.ok(legs >= 100 && same >= legs * 0.8 && worst <= 180, `등록 코스 ${legs}구간 가운데 ${same}구간만 같고 가장 큰 차이가 ${worst}초입니다.`)
console.log(`코스 초안의 걷는 시간: 등록 코스 ${legs}구간 가운데 ${same}구간이 같고 가장 큰 차이는 ${worst / 60}분입니다.`)
