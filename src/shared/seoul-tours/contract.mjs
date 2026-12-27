// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절) · [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 일반모드의 관광코스 목록에서 운영자가 고치는 칸. 저장소의 코스(tours.json)를 고치거나 지우고, 새 코스(`own-`)를 만들고, 장소를 더하고 뺀다.
// 장소는 저장소 코스의 것만 쓰면 이름의 목록이고, 그 밖에는 이름과 자리(`at`), 앞 장소에서 오는 길(`path`, `metres`)을 든 목록이다.
import tours from './tours.mjs'
import { isPoint, walkError } from './walk.mjs'

export { tours }
/** 장소 수의 상한은 지도의 번호 표식(game-map/src/explore/courses/courses.css)과 같다. `bytes`는 DB의 한 판본 상한이다. */
export const limits = { title: 40, intro: 80, name: 40, by: 20, stops: 12, tours: 60, bytes: 200_000 }
/** 한국어 말고 이름과 소개를 적는 언어. 같은 뜻에 글자가 더 들어 칸의 길이는 두 배다. */
export const tongues = ['en', 'ja', 'de']
const known = new Map(tours.map(tour => [tour.id, tour]))
export const isOwn = id => typeof id === 'string' && /^own-[a-z0-9]{6,12}$/u.test(id)
const text = (value, most, least) => typeof value === 'string' && value === value.trim() && value.length >= least && value.length <= most && !/[\u0000-\u001f\u007f]/u.test(value)
const isDay = value => value === '' || typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
const isRow = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

export const defaults = { tours: tours.map(({ id, title, stops }) => ({ id, title, intro: '', shown: true, from: '', until: '', stops: [...stops] })) }
/** 새 코스. 이름과 장소를 넣어야 저장된다. */
export const blankTour = id => ({ id, title: '', intro: '', shown: true, from: '', until: '', by: '', stops: [] })

const isNamed = stops => stops.every(stop => typeof stop === 'string')
/** 자치구가 공개한 순서 그대로인지. */
export const inOrder = ({ id, stops }) => known.get(id)?.stops.length === stops.length && known.get(id).stops.every((name, index) => stops[index] === name)

/** 비워 두지 않은 외국어만. 없으면 칸을 두지 않는다. */
function wordsOf(words, fields) {
  const kept = tongues.map(tongue => [tongue, fields ? Object.fromEntries(fields.map(field => [field, words?.[tongue]?.[field]]).filter(([, value]) => value)) : words?.[tongue]])
    .filter(([, value]) => fields ? Object.keys(value).length : value)
  return kept.length ? { words: Object.fromEntries(kept) } : {}
}
const titleWords = ['title', 'intro']

function wordsError(words) {
  if (words === undefined) return
  if (!isRow(words)) return '외국어 칸을 다시 적는다'
  for (const tongue of tongues) for (const field of titleWords) {
    const value = words[tongue]?.[field]
    if (value !== undefined && !text(value, limits[field] * 2, 0)) return `외국어 이름은 ${limits.title * 2}자, 소개는 ${limits.intro * 2}자까지다`
  }
}

/** 장소 하나하나의 까닭. 두 장소 사이의 길은 보지 않는다. */
function stopsError(stops, id) {
  if (!Array.isArray(stops) || stops.length < 2) return '장소를 두 곳 이상 넣는다'
  if (stops.length > limits.stops) return `장소는 ${limits.stops}곳까지다. 지도의 번호 표식이 ${limits.stops}까지 있다`
  if (isNamed(stops)) {
    if (stops.some(name => !known.get(id)?.stops.includes(name))) return '이 코스에 없는 장소가 있다'
  } else for (const stop of stops) {
    if (!isRow(stop) || !text(stop.name, limits.name, 1)) return `장소의 이름은 1~${limits.name}자다`
    if (!isPoint(stop.at)) return `${stop.name}의 위도와 경도가 서울 밖이다`
    if (stop.words !== undefined && (!isRow(stop.words) || tongues.some(tongue => stop.words[tongue] !== undefined && !text(stop.words[tongue], limits.name * 2, 0)))) return `${stop.name}의 외국어 이름은 ${limits.name * 2}자까지다`
  }
  const names = stops.map(stop => stop.name ?? stop), twice = names.find((name, index) => names.indexOf(name) !== index)
  if (twice) return `같은 장소를 두 번 넣었다: ${twice}`
}

/** 칸마다 틀린 까닭. 맞으면 없다. */
const checks = {
  title: value => text(value, limits.title, 1) ? undefined : `이름은 1~${limits.title}자다`,
  intro: value => text(value, limits.intro, 0) ? undefined : `소개는 ${limits.intro}자까지다`,
  words: wordsError,
  shown: value => typeof value === 'boolean' ? undefined : '공개 여부를 고른다',
  from: value => isDay(value) ? undefined : '시작일을 다시 고른다',
  until: value => isDay(value) ? undefined : '종료일을 다시 고른다',
  stops: stopsError,
}
const byError = value => value === undefined || text(value, limits.by, 0) ? undefined : `자치구는 ${limits.by}자까지다`

/** 이어지는 두 장소마다 길이 없는 까닭. 저장소에 만들어 둔 길(`built`)이 있으면 그것을 쓰므로 보지 않는다. */
function walksError(stops, built) {
  for (const [index, to] of stops.entries()) {
    const from = stops[index - 1]
    if (!from || built(from, to)) continue
    const why = walkError(from, to)
    if (why) return `${from.name}에서 ${to.name}까지 ${why}`
  }
}

/** PostgreSQL이 jsonb를 글로 적은 크기. 쉼표와 쌍점 뒤에 빈칸이 하나씩 붙는다. */
export function storedBytes(content) {
  const written = JSON.stringify(content)
  return new TextEncoder().encode(written).length + (written.replace(/"(?:[^"\\]|\\.)*"/gu, '').match(/[,:]/gu)?.length ?? 0)
}

function rowErrors(row, built) {
  const found = [
    ...Object.entries(checks).map(([field, check]) => [field, check(row[field], row.id)]),
    ['by', isOwn(row.id) ? byError(row.by) : undefined],
    ['until', isDay(row.from) && isDay(row.until) && row.from && row.until && row.from > row.until ? '종료일이 시작일보다 빠르다' : undefined],
  ]
  if (!stopsError(row.stops, row.id) && !isNamed(row.stops)) found.push(['stops', walksError(row.stops, built)])
  return found.filter(([, message]) => message).map(([field, message]) => ({ field: `${row.id}.${field}`, message }))
}

/**
 * 저장할 수 없는 까닭. `built(앞, 뒤)`는 두 장소 사이에 저장소가 만들어 둔 길을 준다.
 * @param {(from: { name: string, at: number[] }, to: { name: string, at: number[] }) => unknown} built
 * @returns {{ field: string, message: string }[]}
 */
export function tourErrors(content, built = () => undefined) {
  const rows = content?.tours, removed = content?.removed ?? [], whole = message => [{ field: 'tours', message }]
  if (!Array.isArray(rows) || rows.some(row => !known.has(row?.id) && !isOwn(row?.id))) return whole('모르는 코스가 있다')
  if (rows.length > limits.tours) return whole(`코스는 ${limits.tours}개까지다`)
  if (!Array.isArray(removed) || removed.some(id => !known.has(id))) return whole('지운 코스의 번호가 틀렸다')
  const ids = [...rows.map(row => row.id), ...removed]
  if (new Set(ids).size !== ids.length) return whole('같은 코스를 두 번 넣었다')
  const errors = rows.flatMap(row => rowErrors(row, built))
  if (errors.length) return errors
  return storedBytes(storedTours(content, built)) > limits.bytes ? whole('목록이 한 번에 저장할 크기를 넘었다. 코스나 장소를 줄인다') : []
}

const storedStop = built => (stop, index, all) => {
  const { name, at, words, path, metres } = stop, before = all[index - 1]
  return { name, at, ...wordsOf(words), ...(before && !built(before, stop) ? { path, metres } : {}) }
}
/** 저장하는 모양. 모르는 칸과 비운 외국어, 저장소에 있는 길은 버린다. */
export const storedTours = ({ tours: rows, removed = [] }, built = () => undefined) => ({
  tours: rows.map(({ id, title, intro, words, shown, from, until, by, stops }) => ({
    id, title, intro, ...wordsOf(words, titleWords), shown, from, until, ...(isOwn(id) && by ? { by } : {}),
    stops: isNamed(stops) ? stops : stops.map(storedStop(built)),
  })),
  ...(removed.length ? { removed } : {}),
})

/** 화면이 쓰는 목록. 모르는 코스와 틀린 칸은 버리고, 저장한 값에 없는 코스는 뒤에 붙인다. 만든 코스는 이름이나 장소가 틀리면 그 코스만 버린다. */
export function toursFrom(content) {
  const given = Array.isArray(content?.tours) ? content.tours : [], seen = new Set(), rows = []
  for (const row of given) {
    const own = isOwn(row?.id), kept = own ? blankTour(row.id) : defaults.tours.find(tour => tour.id === row?.id)
    if (!kept || seen.has(kept.id) || own && (checks.title(row.title) || stopsError(row.stops, row.id))) continue
    seen.add(kept.id)
    const { words, by, ...read } = { ...kept, ...Object.fromEntries(Object.entries(checks).filter(([field, check]) => row[field] !== undefined && !check(row[field], kept.id)).map(([field]) => [field, row[field]])) }
    rows.push({ ...read, ...wordsOf(words, titleWords), ...(own ? { by: byError(row.by) ? '' : row.by ?? '' } : {}) })
  }
  const removed = [...new Set(Array.isArray(content?.removed) ? content.removed : [])].filter(id => known.has(id) && !seen.has(id))
  return { tours: [...rows, ...defaults.tours.filter(tour => !seen.has(tour.id) && !removed.includes(tour.id))], ...(removed.length ? { removed } : {}) }
}

/** 한국 날짜 `day` 에 목록에 보이는 코스인지. 시작일과 종료일을 포함한다. */
export const openOn = ({ shown, from, until }, day) => shown && (!from || day >= from) && (!until || day <= until)
