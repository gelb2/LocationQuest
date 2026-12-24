// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
import { openOn, toursFrom } from './contract.mjs'
import { publishedContent } from '../published.mjs'

/** 운영 화면에서 저장한 순서와 이름으로 만든 목록. 숨겼거나 기간이 아닌 코스는 뺀다. 장소와 길은 지도의 목록 그대로다. */
export function openTours(list, content, now = Date.now()) {
  const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10), known = new Map(list.map(course => [course.id, course])), rows = toursFrom(content).tours
  const listed = new Set(rows.map(row => row.id))
  return [
    ...rows.filter(row => known.has(row.id) && openOn(row, day)).map(({ id, title, intro }) => ({ ...known.get(id), title, intro })),
    ...list.filter(course => !listed.has(course.id)),
  ]
}

let ready
/** 지도를 열 때 한 번 받아 `courses` 를 바꾼다. 받지 못하면 그대로 둔다. */
export const toursReady = (courses, options) => ready ??= publishedContent('/api/map/tours', options)
  .then(content => { if (content) courses.splice(0, courses.length, ...openTours([...courses], content)); })
