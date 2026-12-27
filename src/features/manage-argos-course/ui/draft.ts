// 정본: [지도 코스 조절](../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 화면에서 고치는 코스의 계산. 찻길까지의 거리와 구간의 미터는 도로 지도의 답으로만 채운다.
import { kilometres, planMetres } from '@/shared/argos-course/lengths.mjs'
import { blankCourse, blankPlace, everyCourse, fixed, isOwn, legsError, limits, ownIn, planIds, tongues } from '@/shared/argos-course/own.mjs'
import type { ArgosCourse, OpenCourse, OwnPlace, Words } from '../contract'

export type Question = { spot: number[] } | { route: { origin: string; stops: string[]; places: OwnPlace[] } }
export interface Found { roadM?: number; legs?: number[]; metres?: number; cut?: [string, string]; off?: string; reason?: 'lost' | 'outside' }
/** `turn`이 바뀔 때만 지도가 `at`을 가운데로 옮긴다. */
export interface View { places: OwnPlace[]; turn?: number; at?: number[]; route?: { origin: string; stops: string[] } }
/** 물음마다 지도가 준 답. */
export type Answers = Record<string, Found>
type Row = Pick<OpenCourse, 'id' | 'stops'>

const newId = () => 'own_' + crypto.randomUUID().slice(0, 8)
export const newCourse = () => blankCourse(newId())
export const newPlace = () => blankPlace(newId())

const usedBy = (course: ArgosCourse, stops: string[]) => course.places.filter(({ id }) => stops.includes(id))
export const spotKey = ({ coords }: OwnPlace) => coords ? `spot ${coords.lat},${coords.lng}` : ''
/** 길은 출발지, 장소의 차례, 새 장소의 자리와 반경이 정한다. 하나라도 바뀌면 다시 잰다. */
export const routeKey = (course: ArgosCourse, stops: string[]) => 'route ' + JSON.stringify([course.origin, stops, usedBy(course, stops).map(({ id, coords, radiusM, tier }) => [id, coords, radiusM, tier])])
const placed = ({ coords, radiusM }: OwnPlace) => Boolean(coords) && Number.isInteger(radiusM) && radiusM >= limits.radiusM[0] && radiusM <= limits.radiusM[1]

/** 저장한 값에 든 답. 을지로3가 아닌 출발지에서의 전체 거리는 저장하지 않아 구간만 안다. */
export function answersIn(course: ArgosCourse): Answers {
  const known: Answers = {}
  for (const place of course.places) if (place.coords && place.roadM !== undefined) known[spotKey(place)] = { roadM: place.roadM }
  for (const { id, stops } of everyCourse(course)) {
    const legs = course.legs[id]
    if (!ownIn(stops) || legsError(stops, legs, course.places)) continue
    known[routeKey(course, stops)] = { legs, ...(course.origin === fixed.start && { metres: legs.reduce((sum, metres) => sum + metres, 0) }) }
  }
  return known
}

/** 아직 답을 모르는 물음. 자리나 반경을 다 적지 않은 장소가 든 길은 묻지 않는다. */
export function questions(course: ArgosCourse, answers: Answers) {
  const asked = new Map<string, Question>()
  for (const place of course.places) if (place.coords && !answers[spotKey(place)]) asked.set(spotKey(place), { spot: [place.coords.lat, place.coords.lng] })
  for (const { stops } of everyCourse(course)) {
    const key = routeKey(course, stops), places = usedBy(course, stops)
    if (ownIn(stops) && !answers[key] && places.every(placed)) asked.set(key, { route: { origin: course.origin, stops, places } })
  }
  return asked
}

/** 출발지에서 신림동까지의 거리. 저장소의 장소만 지나는 길은 표에서, 새 장소를 지나는 길은 지도에서 잰다. */
export function lengthOf(course: ArgosCourse, { stops }: Row, answers: Answers) {
  if (!ownIn(stops)) return { metres: planMetres(course.origin, stops), text: kilometres(planMetres(course.origin, stops)) }
  const found = answers[routeKey(course, stops)]
  if (found?.metres !== undefined) return { metres: found.metres, text: kilometres(found.metres) }
  if (found?.legs) return { text: `을지로3가에서 ${kilometres(found.legs.reduce((sum, metres) => sum + metres, 0))}` }
  return { text: found ? '길이 이어지지 않음' : usedBy(course, stops).every(placed) ? '거리를 재는 중' : '거리를 모름' }
}

/** 저장소의 세 길 가운데 바로 다음 길보다 긴 길. */
export function longerPlans(course: ArgosCourse, answers: Answers, names: Record<string, string>) {
  const metres = planIds.map(id => lengthOf(course, { id, stops: course.plans[id] }, answers).metres)
  return Object.fromEntries(planIds.map((id, i) => {
    const over = (metres[i] ?? 0) - (metres[i + 1] ?? Infinity)
    return [id, over > 0 ? `${names[planIds[i + 1]]}보다 ${over < 100 ? '조금' : kilometres(over)} 깁니다.` : undefined]
  }))
}

/** 길이 이어지지 않거나 새 장소에 닿지 않는 까닭. 있으면 저장하지 않는다. */
export function trouble(course: ArgosCourse, { stops }: Row, answers: Answers, names: Record<string, string>) {
  const found = ownIn(stops) ? answers[routeKey(course, stops)] : undefined
  if (found?.cut) return `${names[found.cut[0]]}에서 ${names[found.cut[1]]}까지 차가 다니는 길이 이어지지 않습니다. 장소를 빼거나 자리를 옮기세요.`
  if (found?.off) return `차가 다니는 길이 ${names[found.off]}의 반경 안을 지나지 않습니다. 자리를 길 쪽으로 옮기거나 반경을 넓히세요.`
  if (found?.reason) return '지도 자료를 받지 못해 길을 재지 못했습니다.'
}

function trimmed(words?: Words) {
  const kept = tongues.map(tongue => [tongue, words?.[tongue]?.trim()]).filter(([, value]) => value)
  return kept.length ? { words: Object.fromEntries(kept) as Words } : { words: undefined }
}
/** 저장할 값. 지도의 답을 채우고 이름 앞뒤의 빈칸을 뗀다. */
export function sending(course: ArgosCourse, answers: Answers): ArgosCourse {
  const legs = Object.fromEntries(everyCourse(course).flatMap(({ id, stops }) => { const found = ownIn(stops) ? answers[routeKey(course, stops)] : undefined; return found?.legs ? [[id, found.legs]] : [] }))
  return { ...course, legs, courses: course.courses.map(row => ({ ...row, name: row.name.trim(), ...trimmed(row.words) })),
    places: course.places.map(place => ({ ...place, name: place.name.trim(), ...trimmed(place.words), roadM: answers[spotKey(place)]?.roadM })) }
}

/** 새 장소를 지운 값. 그 장소를 쓰던 코스에서는 그 장소만 빠진다. */
export function withoutPlace(course: ArgosCourse, id: string): ArgosCourse {
  const less = (stops: string[]) => stops.filter(stop => stop !== id)
  return { ...course, places: course.places.filter(place => place.id !== id), plans: Object.fromEntries(planIds.map(plan => [plan, less(course.plans[plan])])) as ArgosCourse['plans'], courses: course.courses.map(row => ({ ...row, stops: less(row.stops) })) }
}
/** 지운 코스를 되살릴 때, 그사이 지운 새 장소를 뺀다. */
export const standing = (course: ArgosCourse, stops: string[]) => stops.filter(id => !isOwn(id) || course.places.some(place => place.id === id))
