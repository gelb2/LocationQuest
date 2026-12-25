// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
import { openOn, toursFrom } from './contract.mjs'
import { publishedContent } from '../published.mjs'

const isPoint = value => Array.isArray(value) && value.length === 2 && value[0] > 37.4 && value[0] < 37.75 && value[1] > 126.7 && value[1] < 127.3

/** 지도의 장소와 자리가 모두 같고 길이 온전할 때만 바꾼 순서를 쓴다. 저장한 뒤 지도의 장소가 바뀌었으면 지도의 순서다. */
function routeFor({ stops }, route) {
  if (!Array.isArray(route) || route.length !== stops.length || new Set(route.map(stop => stop?.name)).size !== stops.length) return
  const whole = route.every((stop, index) => stop && stops.some(({ name, at }) => name === stop.name && at[0] === stop.at?.[0] && at[1] === stop.at[1])
    && (!index || Array.isArray(stop.path) && stop.path.every(isPoint) && stop.metres >= 0 && stop.metres < 20_000))
  return whole ? { stops: route, reordered: true } : undefined
}

/** 운영 화면에서 저장한 순서와 이름으로 만든 목록. 숨겼거나 기간이 아닌 코스는 뺀다. 장소의 순서를 바꾼 코스는 함께 온 길을 쓴다. */
export function openTours(list, content, now = Date.now()) {
  const routes = new Map((Array.isArray(content?.tours) ? content.tours : []).map(row => [row?.id, row?.route]))
  const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10), known = new Map(list.map(course => [course.id, course])), rows = toursFrom(content).tours
  const listed = new Set(rows.map(row => row.id))
  return [
    ...rows.filter(row => known.has(row.id) && openOn(row, day)).map(({ id, title, intro }) => ({ ...known.get(id), title, intro, ...routeFor(known.get(id), routes.get(id)) })),
    ...list.filter(course => !listed.has(course.id)),
  ]
}

let ready
/** 지도를 열 때 한 번 받아 `courses` 를 바꾼다. 받지 못하면 그대로 둔다. */
export const toursReady = (courses, options) => ready ??= publishedContent('/api/map/tours', options)
  .then(content => { if (content) courses.splice(0, courses.length, ...openTours([...courses], content)); })
