// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 서버만 쓴다. 장소의 순서를 바꾼 코스에 걷는 길을 붙인다. 길은 game-map/tools/courses/links.mjs 가 만든다.
import rows from './links.json' with { type: 'json' }
import { inOrder } from './contract.mjs'

const known = new Map(rows.map(row => [row.id, row]))

/** `names` 순서로 놓은 장소와, 앞 장소에서 오는 길. */
export function routeOf(id, names) {
  const { stops, links } = known.get(id), order = names.map(name => stops.findIndex(stop => stop.name === name))
  return order.map((here, index) => {
    if (!index) return stops[here]
    const before = order[index - 1], { path, metres } = links[`${Math.min(before, here)}-${Math.max(before, here)}`]
    return { ...stops[here], path: before < here ? path : path.toReversed(), metres }
  })
}

/** 게임이 받는 내용. 순서를 바꾸지 않은 코스는 지도에 든 길을 쓰므로 길을 싣지 않는다. */
export const publicTours = ({ tours }) => ({ tours: tours.map(tour => inOrder(tour) ? tour : { ...tour, route: routeOf(tour.id, tour.stops) }) })
