// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 두 장소 사이의 길이 온전한지 본다. 길은 운영 화면이 연 지도가 찾아 보내고(game-map/src/mapped/course-legs.js), 서버는 지도 없이 점만 보고 가린다.

const latMetres = 110_990, lonMetres = 111_458
/** 두 자리([위도, 경도]) 사이의 미터. 서울 안에서 0.1% 안에 맞는다. */
export const far = ([a, b], [c, d]) => Math.hypot((a - c) * latMetres, (b - d) * lonMetres * Math.cos(a * Math.PI / 180))
/** 서울 지도 안의 [위도, 경도]. */
export const isPoint = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value[0] > 37.4 && value[0] < 37.75 && value[1] > 126.7 && value[1] < 127.3

/** 길의 처음과 끝은 두 장소에서 `touch`, 이웃한 두 점은 `step` 안이다. 지도는 이보다 촘촘하게 보낸다. */
const touch = 10, step = 110, points = 1000, longest = 20_000
/** 두 장소가 `line`보다 먼데 모든 점이 곧은 선에서 `bent` 안이면 두 곳을 그냥 이은 선이다. 곧은 보도를 걷는 길도 이만큼은 벗어난다. */
const line = 500, bent = .5

const wrong = '걷는 길이 온전하지 않다. 길을 다시 찾는다'
/** @returns 저장할 수 없는 까닭. 길이 온전하면 없다. */
export function walkError({ at: from }, { at: to, path, metres }) {
  if (path === undefined || metres === undefined) return '걷는 길이 없다'
  if (!Array.isArray(path) || path.length > points || !path.every(isPoint) || !Number.isFinite(metres) || metres < 0 || metres >= longest) return wrong
  const apart = far(from, to), whole = [from, ...path, to], pieces = whole.slice(1).map((here, index) => far(whole[index], here))
  if (path.length ? far(from, path[0]) > touch || far(path.at(-1), to) > touch : apart > touch) return wrong
  const length = pieces.reduce((sum, piece) => sum + piece, 0)
  if (pieces.some(piece => piece > step) || Math.abs(length - metres) > 10 + length / 100) return wrong
  if (apart <= line) return
  const [dy, dx] = [(to[0] - from[0]) * latMetres, (to[1] - from[1]) * lonMetres * Math.cos(from[0] * Math.PI / 180)]
  const aside = ([lat, lon]) => Math.abs((lat - from[0]) * latMetres * dx - (lon - from[1]) * lonMetres * Math.cos(from[0] * Math.PI / 180) * dy) / Math.hypot(dx, dy)
  return path.some(point => aside(point) >= bent) ? undefined : wrong
}
