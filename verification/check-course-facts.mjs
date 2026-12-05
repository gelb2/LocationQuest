// The course facts the cards and the participant AI tools share, against the course files and the course policy.
// [코스 정책](../QUEST-COURSE-CANON.md#코스-정책)
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { register } from 'node:module'

// The app imports without file extensions and through `@/`. Node needs both spelled out.
const src = new URL('../src/', import.meta.url).href
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) specifier = ${JSON.stringify(src)} + specifier.slice(2)
  if (/^(\\.\\.?\\/|file:)/.test(specifier) && !/\\.[a-z]+$/.test(specifier)) return next(specifier + '.ts', context)
  return next(specifier, context)
}`))
const { courseFacts, courseSummary, coursePath, factLabels, themeCounts } = await import('../src/entities/quest/course-facts.ts')

const folder = new URL('../db/places/', import.meta.url)
let checked = 0
for (const file of readdirSync(folder).filter(name => name.endsWith('.json'))) {
  const area = JSON.parse(readFileSync(new URL(file, folder), 'utf8')), places = area.places, title = area.program.name
  const meters = places.reduce((sum, place) => sum + place.walkMeters, 0), facts = courseFacts(title, places.length)
  const minutes = Math.round((Math.round(meters) / 63 + places.length * 2) / 5) * 5
  assert.deepEqual(facts, { places: places.length, meters: Math.round(meters), minutes, level: minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움',
    untimed: area.course.timeLimit === false }, title)
  const label = factLabels(facts)
  assert.ok(courseSummary(title, places.length).includes(`거리 ${label.distance}, 예상 시간 ${label.time}, 난이도 ${label.level}.`), title)
  const themes = themeCounts(places.map(place => place.kind))
  assert.ok(Object.values(themes).reduce((sum, count) => sum + count, 0) <= places.length, title)
  assert.equal(themes.다리 ?? 0, places.filter(place => place.kind === '다리').length, title)
  assert.equal(coursePath(area.course.runId), '/runs/' + area.course.runId)
  checked++
}
assert.deepEqual(courseFacts('운영 화면에서 만든 코스', 5), { places: 5, untimed: false })
assert.equal(courseSummary(null, 5), '경기도 광주시에서 장소 5곳을 걸어서 찾아가 사진을 찍는 코스입니다.')
assert.deepEqual(themeCounts(['성문', '누각', '섬', '버스정류장', '바위']), { 문화유산: 2, 물가: 1 })
console.log(`코스 ${checked}개의 장소 수·거리·예상 시간·난이도·제한 시간 없음·테마·게임 주소가 코스 파일과 코스 정책에 맞습니다.`)
