// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 서버만 쓴다. 저장소 코스의 장소들 사이에 만들어 둔 길을 붙인다. 길은 game-map/tools/courses/links.mjs 가 만든다.
import rows from './links.json' with { type: 'json' }
import { inOrder, storedTours, tourErrors } from './contract.mjs'

const known = new Map(rows.map(row => [row.id, row]))
const sameSpot = (a, b) => a?.name === b?.name && a?.at?.[0] === b?.at?.[0] && a?.at?.[1] === b?.at?.[1]

function linkOf({ links }, before, here) {
  const { path, metres } = links[`${Math.min(before, here)}-${Math.max(before, here)}`]
  return { path: before < here ? path : path.toReversed(), metres }
}

/** `names` 순서로 놓은 장소와, 앞 장소에서 오는 길. */
export function routeOf(id, names) {
  const row = known.get(id), order = names.map(name => row.stops.findIndex(stop => stop.name === name))
  return order.map((here, index) => index ? { ...row.stops[here], ...linkOf(row, order[index - 1], here) } : row.stops[here])
}

/** 두 장소가 한 저장소 코스에 함께 있으면 만들어 둔 길을 준다. 이름과 자리가 모두 같아야 한다. */
export function builtWalk(from, to) {
  for (const row of rows) {
    const [before, here] = [from, to].map(spot => row.stops.findIndex(stop => sameSpot(stop, spot)))
    if (before >= 0 && here >= 0 && before !== here) return linkOf(row, before, here)
  }
}

/** 저장소 코스의 장소와 자리. 운영 화면이 고르는 목록이다. */
export const tourPlaces = () => rows.map(({ id, stops }) => ({ id, stops: stops.map(({ name, at }) => ({ name, at })) }))

/** 제 코스의 장소만 남은 저장소 코스는 이름만 적는다. 옛 판본과 같은 모양이고, 지도의 장소가 바뀌어도 이름으로 따라간다. */
function named(tour) {
  const { id, stops } = tour, own = known.get(id)?.stops
  return own && stops.every(stop => !stop.words && own.some(place => sameSpot(place, stop))) ? { ...tour, stops: stops.map(stop => stop.name) } : tour
}

export const savedErrors = list => tourErrors(list, builtWalk)
/** 저장하는 판본. */
export function savedTours(list) {
  const kept = storedTours(list, builtWalk)
  return { ...kept, tours: kept.tours.map(named) }
}

function published(tour) {
  if (typeof tour.stops[0] === 'string') return inOrder(tour) ? tour : { ...tour, route: routeOf(tour.id, tour.stops) }
  return { ...tour, stops: tour.stops.map((stop, index, all) => index ? { ...stop, ...builtWalk(all[index - 1], stop) } : stop) }
}
/** 게임이 받는 내용. 순서를 바꾸지 않은 코스는 지도에 든 길을 쓰므로 길을 싣지 않는다. */
export const publicTours = list => ({ ...list, tours: list.tours.map(published) })
