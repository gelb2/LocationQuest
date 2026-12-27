// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절) · [만든 코스와 새 장소](../../../design/BATTLE-CANON.md#만든-코스와-새-장소)
// 운영자가 더한 코스와 장소. 저장소의 세 길과 웨이브(contract.mjs)에 `places`, `courses`, `hidden`, `legs` 네 칸을 얹는다.
// 네 칸이 없던 때의 저장본은 그대로 읽히고, 네 칸을 모르는 앞 판의 게임은 저장소의 세 길만 쓴다.
// 게임의 장소 목록(game-map/src/battle/argos-places.json)에서 자리와 반경만 옮긴 것이다. 두 목록이 같은지는 game-map/src/argos-own.test.js가 본다.
import sites from './sites.json' with { type: 'json' }
import { far, isPoint } from '../seoul-tours/walk.mjs'
import { courseErrors as baseErrors, courseFrom as baseFrom, defaults as base, fixed, limits as baseLimits, placeIds, planError, planIds, same, storedCourse as baseStored } from './contract.mjs'
import { hongdaeFirst } from './order.mjs'

/** `bytes`는 DB가 받는 한 판본의 상한이다. `courses`와 `places`는 모두 채워도 거기에 들어가는 수다. `radiusM`은 저장소 장소의 가장 작은 값과 가장 큰 값이다.
 * `roadGap`은 전차가 길 끝에서 조금 덜 가거나 비켜서도 반경 안에 서도록 남기는 거리, `legM`은 이웃한 두 장소 사이의 길이 넘지 않는 미터다. */
export const limits = { ...baseLimits, name: 20, courses: 10, places: 10, radiusM: [120, 500], scanSec: [1, 10], roadGap: 20, legM: 100_000, bytes: 24_000 }
/** 한국어 말고 이름을 적는 언어. 칸의 길이는 한국어의 두 배다. */
export const tongues = ['en', 'ja', 'de']
/** 게임이 장소를 쓰는 법: 멈춰 스캔, 반경을 지나가기, 물결 표식으로 지나가기. */
export const tiers = ['CORE', 'PASS_THROUGH', 'TRANSIT']
/** 멈춰 스캔하는 새 장소의 처음 값. 게임의 기본 스캔 시간(game-map/src/battle/argos-run.js)과 같다. */
export const scanSec = 3
export const planLabel = { short: '짧은 길', middle: '중간 길', long: '긴 길' }
export const placeNames = {
  euljiro_3ga: '을지로3가', hongdae_daeheung: '홍대입구', daeheung_dong: '대흥동', sillim_dong: '신림동', han_river_park: '한강공원', gangnam_teheran: '강남 테헤란로', anam_korea_univ: '안암',
  sinchon_yonsei_univ: '신촌', samcheong_dong: '삼청동', seongsu_dong: '성수동', itaewon: '이태원', magok_district: '마곡', hoegi_kyunghee_univ: '회기',
}
export const defaults = { ...base, places: [], courses: [], hidden: [], legs: {} }

/** 만든 코스와 새 장소의 번호. */
export const isOwn = id => typeof id === 'string' && /^own_[a-z0-9]{8}$/u.test(id)
export const ownIn = stops => stops.some(isOwn)
export const blankCourse = id => ({ id, name: '', shown: true, stops: [fixed.start, fixed.scan, fixed.next, fixed.final] })
export const blankPlace = id => ({ id, name: '', tier: 'PASS_THROUGH', coords: undefined, radiusM: 300, scanSec, roadM: undefined })

const isRow = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const within = (value, [low, high]) => Number.isFinite(value) && value >= low && value <= high
const text = (value, most, least) => typeof value === 'string' && value === value.trim() && value.length >= least && value.length <= most && !/[\u0000-\u001f\u007f]/u.test(value)
const list = value => Array.isArray(value) ? value : []

const nameError = value => text(value, limits.name, 1) ? undefined : `이름은 1~${limits.name}자다`
const wordsError = words => words === undefined || isRow(words) && tongues.every(tongue => words[tongue] === undefined || text(words[tongue], limits.name * 2, 0)) ? undefined : `외국어 이름은 ${limits.name * 2}자까지다`
/** 비워 두지 않은 외국어만. 없으면 칸을 두지 않는다. */
function wordsOf(words) {
  const kept = tongues.map(tongue => [tongue, words?.[tongue]]).filter(([, value]) => value)
  return kept.length ? { words: Object.fromEntries(kept) } : {}
}

const placeChecks = {
  name: ({ name }) => nameError(name),
  words: ({ words }) => wordsError(words),
  tier: ({ tier }) => tiers.includes(tier) ? undefined : '멈춰 스캔할지 지나갈지 고른다',
  coords: ({ coords }) => isRow(coords) && isPoint([coords.lat, coords.lng]) ? undefined : '위도와 경도가 서울 밖이다',
  radiusM: ({ radiusM }) => Number.isInteger(radiusM) && within(radiusM, limits.radiusM) ? undefined : `반경은 ${limits.radiusM.join('~')}m의 정수다`,
  scanSec: ({ tier, scanSec: seconds }) => tier !== 'CORE' || within(seconds, limits.scanSec) ? undefined : `스캔 시간은 ${limits.scanSec.join('~')}초다`,
}
/** 차가 다니는 길이 반경 안을 지나야 전차가 들어간다. `roadM`은 지도가 잰, 장소 가운데에서 가장 가까운 찻길까지의 미터다. */
export function roadError({ radiusM, roadM }) {
  if (!Number.isFinite(roadM) || roadM < 0) return '차가 다니는 길까지의 거리를 지도에서 재야 한다'
  if (roadM > radiusM - limits.roadGap) return `차가 다니는 길이 ${Math.round(roadM)}m 떨어져 있다. 자리를 길 쪽으로 옮기거나 반경을 넓힌다`
}

/** 장소의 차례. 저장소의 장소만 보는 검사(contract.mjs)를 그대로 거치고 새 장소를 얹어 본다. `known`은 새 장소의 번호다. */
export function stopsError(stops, known = []) {
  if (!Array.isArray(stops)) return planError(stops)
  const own = stops.filter(isOwn), rest = planError(stops.filter(id => !isOwn(id)))
  if (rest) return rest
  if (own.some(id => !known.includes(id)) || new Set(own).size !== own.length) return '모르는 장소나 두 번 넣은 장소가 있다'
  if (stops[0] !== fixed.start || stops.at(-1) !== fixed.final) return '을지로3가에서 시작해 홍대입구를 지나 신림동에서 끝난다'
  if (!same(stops, hongdaeFirst(stops))) return '홍대입구 바로 다음은 대흥동이다'
}
/** `legs`는 을지로3가에서 차례로 이은 구간의 미터다. 지도가 도로망으로 재어 보낸다. 전차는 앞 장소의 반경 안에서 떠나 다음 장소의 반경 안에 닿으므로,
 * 두 반경을 뺀 곧은 거리보다 짧으면 자리를 옮기고 다시 재지 않은 값이다. */
export function legsError(stops, legs, places = []) {
  const at = new Map([...sites, ...places].map(({ id, coords, radiusM }) => [id, { point: [coords?.lat, coords?.lng], radiusM }])), wrong = '차가 다니는 길을 지도에서 다시 잰다'
  if (!Array.isArray(legs) || legs.length !== stops.length - 1 || !legs.every(metres => within(metres, [0, limits.legM]))) return wrong
  return legs.every((metres, i) => {
    const from = at.get(stops[i]), to = at.get(stops[i + 1])
    return metres + 1 >= far(from.point, to.point) * .995 - from.radiusM - to.radiusM
  }) ? undefined : wrong
}

/** 게임에 보이는 코스의 차례: 저장소의 세 길, 만든 차례. 숨긴 코스는 뺀다. */
export const openCourses = ({ plans, hidden, courses }) => [
  ...planIds.filter(id => !hidden.includes(id)).map(id => ({ id, name: planLabel[id], stops: plans[id] })),
  ...courses.filter(({ shown }) => shown).map(({ id, name, words, stops }) => ({ id, name, ...(words && { words }), stops })),
]
/** 숨긴 것까지 모든 코스. */
export const everyCourse = ({ plans, courses }) => [...planIds.map(id => ({ id, name: planLabel[id], stops: plans[id] })), ...courses.map(({ id, name, stops }) => ({ id, name, stops }))]

/** 빠진 네 칸을 채운다. */
const whole = course => ({ ...course, places: list(course?.places), courses: list(course?.courses), hidden: list(course?.hidden), legs: isRow(course?.legs) ? course.legs : {} })

function placeErrors(places) {
  const errors = [], names = new Set(Object.values(placeNames))
  if (places.length > limits.places) errors.push({ field: 'places', message: `새 장소는 ${limits.places}곳까지다` })
  if (places.some(place => !isOwn(place?.id)) || new Set(places.map(({ id }) => id)).size !== places.length) return [{ field: 'places', message: '장소의 번호가 틀렸다' }]
  for (const place of places) {
    const wrong = Object.entries(placeChecks).map(([field, check]) => [field, check(place)]).filter(([, message]) => message)
    if (!wrong.length && roadError(place)) wrong.push(['coords', roadError(place)])
    if (names.has(place.name)) wrong.push(['name', '이미 있는 장소의 이름이다'])
    names.add(place.name)
    errors.push(...wrong.map(([field, message]) => ({ field: `${place.id}.${field}`, message })))
  }
  return errors
}

function stopErrors(course) {
  const errors = [], known = course.places.map(({ id }) => id), all = everyCourse(course)
  const fieldOf = id => isOwn(id) ? id + '.stops' : 'plans.' + id
  for (const { id, stops } of all) {
    const message = stopsError(stops, known) ?? (ownIn(stops) ? legsError(stops, course.legs[id], course.places) : undefined)
    if (message) errors.push({ field: fieldOf(id), message })
  }
  if (!errors.length) for (const [i, { id, stops }] of all.entries()) {
    if (all.slice(0, i).some(other => same(other.stops, stops))) errors.push({ field: fieldOf(id), message: '다른 길과 순서가 같다' })
  }
  return errors
}

/** 저장할 수 없는 까닭. @returns {{ field: string, message: string }[]} */
export function courseErrors(given) {
  if (!isRow(given)) return baseErrors(given)
  const course = whole(given), { courses, hidden, autoPlan } = course, wrong = (field, message) => [{ field, message }]
  if (courses.some(row => !isOwn(row?.id)) || new Set(courses.map(({ id }) => id)).size !== courses.length) return wrong('courses', '코스의 번호가 틀렸다')
  if (!isRow(course.plans)) return baseErrors(given)
  // 길과 자동 투입은 새 장소와 만든 코스까지 보므로 저장소의 값으로 두고 나머지 칸만 앞의 검사에 맡긴다.
  const errors = [...baseErrors({ ...course, autoPlan: base.autoPlan, plans: base.plans }), ...placeErrors(course.places)]
  const names = new Set([...Object.values(planLabel), '직접 짜기'])
  for (const { id, name, words, shown } of courses) {
    for (const [field, message] of [['name', nameError(name) ?? (names.has(name) ? '이미 있는 코스의 이름이다' : undefined)], ['words', wordsError(words)], ['shown', typeof shown === 'boolean' ? undefined : '공개 여부를 고른다']]) {
      if (message) errors.push({ field: `${id}.${field}`, message })
    }
    names.add(name)
  }
  if (courses.length > limits.courses) errors.push(...wrong('courses', `코스는 ${limits.courses}개까지 만든다`))
  if (hidden.some(id => !planIds.includes(id)) || new Set(hidden).size !== hidden.length) errors.push(...wrong('courses', '숨긴 코스의 번호가 틀렸다'))
  errors.push(...stopErrors(course))
  const open = openCourses(course)
  if (!open.length) errors.push(...wrong('courses', '게임에 보이는 코스가 하나는 있어야 한다'))
  else if (!open.some(({ id }) => id === autoPlan)) errors.push(...wrong('autoPlan', '자동 투입이 고르는 코스는 지우거나 숨기지 못한다. 자동 투입의 코스를 먼저 바꾼다'))
  return errors
}

const storedPlace = ({ id, name, words, tier, coords: { lat, lng }, radiusM, scanSec: seconds, roadM }) => ({ id, name, ...wordsOf(words), tier, coords: { lat, lng }, radiusM, ...(tier === 'CORE' ? { scanSec: seconds } : {}), roadM: Math.round(roadM) })

/** 저장하는 모양. 모르는 칸과 비운 외국어를 버리고, 더한 것이 없으면 앞 판의 저장본과 같은 모양이다. */
export function storedCourse(given) {
  const course = whole(given), legs = Object.fromEntries(everyCourse(course).filter(({ stops }) => ownIn(stops)).map(({ id }) => [id, course.legs[id].map(metres => Math.round(metres))]))
  return {
    ...baseStored(course),
    ...(course.places.length ? { places: course.places.map(storedPlace) } : {}),
    ...(course.courses.length ? { courses: course.courses.map(({ id, name, words, shown, stops }) => ({ id, name, ...wordsOf(words), shown, stops })) } : {}),
    ...(course.hidden.length ? { hidden: planIds.filter(id => course.hidden.includes(id)) } : {}),
    ...(Object.keys(legs).length ? { legs } : {}),
  }
}

function placesFrom(content) {
  const seen = new Set()
  return list(content.places).filter(place => isRow(place) && isOwn(place.id) && !seen.has(place.id) && Object.entries(placeChecks).every(([field, check]) => field === 'words' || !check(place)) && !roadError(place) && seen.add(place.id))
    .slice(0, limits.places).map(place => storedPlace({ ...place, words: wordsError(place.words) ? undefined : place.words }))
}
/** 없어진 새 장소를 빼고 홍대입구 다음에 대흥동을 넣은 차례. */
function orderFrom(stops, known) {
  const kept = Array.isArray(stops) ? stops.filter(id => !isOwn(id) || known.includes(id)) : stops
  return Array.isArray(kept) && new Set(kept).size === kept.length ? hongdaeFirst(kept) : kept
}

/** 게임과 화면이 쓰는 값. 맞는 칸만 쓴다. 틀린 장소나 코스는 그것만 빼고, 자동 투입의 코스가 없어졌으면 기본 코스로 돌린다. */
export function courseFrom(content) {
  const given = isRow(content) ? content : {}, read = baseFrom({ ...given, plans: undefined }), places = placesFrom(given), known = places.map(({ id }) => id)
  const plans = { ...read.plans }
  for (const id of planIds) {
    const order = orderFrom(given.plans?.[id], known)
    if (!stopsError(order, known)) plans[id] = order
  }
  const alike = planIds.some((id, i) => planIds.slice(0, i).some(other => same(plans[other], plans[id])))
  const seen = new Set(), courses = list(given.courses).filter(row => isRow(row) && isOwn(row.id) && !seen.has(row.id) && !nameError(row.name) && !stopsError(orderFrom(row.stops, known), known) && seen.add(row.id))
    .slice(0, limits.courses).map(({ id, name, words, shown, stops }) => ({ id, name, ...wordsOf(wordsError(words) ? undefined : words), shown: shown !== false, stops: orderFrom(stops, known) }))
  const course = { ...read, plans: alike ? structuredClone(base.plans) : plans, places, courses, hidden: planIds.filter(id => list(given.hidden).includes(id)), legs: {} }
  for (const { id, stops } of everyCourse(course)) if (ownIn(stops) && !legsError(stops, given.legs?.[id], places)) course.legs[id] = given.legs[id]
  return steady(course, given.autoPlan)
}

/** 보이는 코스가 하나는 있고, 자동 투입의 코스가 그 안에 있게 한다. */
function steady(course, wanted = course.autoPlan) {
  if (!openCourses(course).length) course.hidden = []
  const open = openCourses(course), has = id => open.some(row => row.id === id)
  course.autoPlan = has(wanted) ? wanted : has(base.autoPlan) ? base.autoPlan : open[0].id
  return course
}

/** 도로망이 바뀌어 길이 끊긴 코스를 뺀 값. 만든 코스는 빠지고 저장소의 길은 저장소의 차례로 돌아간다. */
export function withoutCourses(course, ids) {
  const legs = Object.fromEntries(Object.entries(course.legs).filter(([id]) => !ids.includes(id)))
  return steady({ ...course, plans: { ...course.plans, ...Object.fromEntries(planIds.filter(id => ids.includes(id)).map(id => [id, [...base.plans[id]]])) }, courses: course.courses.filter(({ id }) => !ids.includes(id)), legs })
}

/** 새 장소의 말풍선 자리(argos-copy/talk)와 티커 상황(argos-copy)의 이름. 기본 글은 없다. */
export const placeSlot = id => 'place_' + id
export const placeSituation = id => 'PLACE_' + id

export { fixed, placeIds, planIds }
