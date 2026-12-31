// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
import { openOn, toursFrom } from './contract.mjs'
import { isPoint } from './walk.mjs'
import { publishedContent } from '../published.mjs'

/** 장소마다 앞 장소에서 오는 길이 온전한지. */
const walked = stops => stops.every((stop, index) => stop && (!index || Array.isArray(stop.path) && stop.path.every(isPoint) && stop.metres >= 0 && stop.metres < 20_000))

/** 지도의 장소와 자리가 모두 같고 길이 온전할 때만 바꾼 순서와 뺀 장소를 쓴다. 저장한 뒤 지도의 장소가 바뀌었으면 지도의 순서다. */
function routeFor({ stops }, names, route) {
  if (!Array.isArray(route) || route.length !== names.length || !walked(route)) return
  const whole = route.every((stop, index) => stop.name === names[index] && stops.some(({ name, at }) => name === stop.name && at[0] === stop.at?.[0] && at[1] === stop.at[1]))
  return whole ? { stops: route, reordered: true } : undefined
}

/** 저장한 줄 하나로 만든 코스. 만든 코스의 길이 깨졌으면 빼고, 저장소 코스는 지도의 순서로 돌아간다. */
function courseFrom(course, { id, title, intro, words, by, stops }, route) {
  const made = typeof stops[0] === 'string' ? undefined : walked(stops) && { stops, made: true }
  if (!course && !made) return []
  return [{ ...course ?? { id, by }, title, intro, ...(words && { words }), ...(made || course && routeFor(course, stops, route)) }]
}

/** 운영 화면에서 저장한 값으로 만든 목록. 지웠거나 숨겼거나 기간이 아닌 코스는 뺀다. 장소의 순서를 바꾼 코스는 함께 온 길을 쓴다. */
export function openTours(list, content, now = Date.now()) {
  const routes = new Map((Array.isArray(content?.tours) ? content.tours : []).map(row => [row?.id, row?.route]))
  const day = new Date(now + 9 * 3_600_000).toISOString().slice(0, 10), known = new Map(list.map(course => [course.id, course])), { tours: rows, removed = [] } = toursFrom(content)
  const listed = new Set([...rows.map(row => row.id), ...removed])
  return [
    ...rows.filter(row => openOn(row, day)).flatMap(row => courseFrom(known.get(row.id), row, routes.get(row.id))),
    ...list.filter(course => !listed.has(course.id)),
  ]
}

let ready
/** 지도를 열 때 한 번 받아 `courses` 를 바꾼다. 받지 못하면 그대로 둔다. */
export const toursReady = (courses, options) => ready ??= publishedContent('/api/map/tours', options)
  .then(content => { if (content) courses.splice(0, courses.length, ...openTours([...courses], content)); })
