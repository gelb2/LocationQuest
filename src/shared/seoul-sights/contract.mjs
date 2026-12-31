// 정본: [행사와 명소 고치기](../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
// 운영 화면과 저장 API가 함께 보는 값의 범위. 게임은 overlay.mjs만 읽는다.
import { nameField, shapes, wordsOf } from './overlay.mjs'

export const tongues = ['ko', 'en', 'ja', 'de']
export const groups = ['events', 'places']
export const kinds = { events: ['festival', 'exhibition', 'performance', 'event'], places: ['sight', 'nature', 'culture', 'market', 'luggage'] }
/** 글자 수와 한 판본의 크기(바이트). 크기는 DB의 상한(073)과 같다. */
export const limits = { name: 300, place: 200, hours: 100, guide: 399, link: 500, bytes: 200_000 }
/** 서울 안의 위도와 경도. 날마다 모으는 자료와 같은 범위다. */
export const seoul = [[37.41, 37.72], [126.76, 127.19]]
export const ownId = /^own-[a-z0-9]{8,32}$/u

const say = {
  kind: '종류를 고르세요.', title: '이름을 적으세요.', name: '이름을 적으세요.', place: '장소를 적으세요.', start: '시작일을 고르세요.', end: '종료일을 고르세요.',
  hours: '시간을 적으세요.', closed: '쉬는 날을 적으세요.', fee: '금액은 0 이상의 정수로 적고 낮은 금액을 앞에 두세요.', at: '위도와 경도를 37.5663, 126.9779처럼 적으세요.', link: 'http나 https로 시작하는 주소를 적으세요.',
}
const line = (text, most) => text.length > most ? `${most}자까지 적으세요. 지금 ${text.length}자입니다.` : /[\u0000-\u001f\u007f]/u.test(text) ? '줄을 바꾸지 말고 한 줄로 적으세요.' : ''
const each = most => value => Object.entries(value).map(([tongue, text]) => tongues.includes(tongue) ? line(text, most) : '모르는 언어가 있습니다.').find(Boolean) ?? ''
const kindOf = group => value => kinds[group].includes(value) ? '' : say.kind
const inSeoul = value => value.every((degree, i) => degree >= seoul[i][0] && degree <= seoul[i][1]) ? '' : '서울 안의 자리를 적으세요.'
const right = () => ''
/** 모양이 맞는 값에서 더 보는 것. */
const rules = {
  events: { kind: kindOf('events'), title: each(limits.name), place: each(limits.place), start: right, end: right, hours: value => line(value, limits.hours), fee: right, at: inSeoul, link: value => line(value, limits.link) },
  places: { kind: kindOf('places'), name: each(limits.name), at: inSeoul, hours: each(limits.guide), closed: each(limits.guide), link: each(limits.link) },
}
const needed = { events: ['kind', 'title', 'start', 'end', 'at'], places: ['kind', 'name', 'at'] }
const isPlain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isRow = row => isPlain(row) && typeof row.id === 'string' && row.id.length > 0 && row.id.length <= 200 && isPlain(row.set)
  && [row.own, row.hidden].every(flag => flag === undefined || flag === true) && ownId.test(row.id) === Boolean(row.own)

/** 한 항목에서 틀린 칸. `entry`는 모은 항목이며 서버는 모르므로 비운다.
 * @returns {{ field: string, message: string }[]} */
export function rowErrors(group, { id, own, set }, entry) {
  const found = {}
  for (const [field, fits] of Object.entries(shapes[group])) {
    const value = set[field]
    if (value === undefined) { if (own && needed[group].includes(field)) found[field] = say[field]; continue }
    found[field] = fits(value) ? rules[group][field](value) : say[field]
    if (found[field] || !isPlain(value) || group === 'places' && field === 'link') continue
    // 서버는 모은 글을 모르므로, 고친 항목은 한국어를 지웠을 때만 안다.
    const said = tidy({ ...wordsOf(entry?.[field]), ...value }), whole = Boolean(own || entry), others = Object.values(said).some(Boolean)
    if (!said.ko && (field === nameField[group] ? whole || said.ko === '' : whole && others)) found[field] = '한국어를 적으세요. 한국어가 없으면 지도에 나오지 않습니다.'
  }
  const [start, end] = [set.start ?? entry?.start, set.end ?? entry?.end]
  if (group === 'events' && !found.start && !found.end && start && end && start > end) found.end = '종료일이 시작일보다 빠릅니다.'
  return Object.entries(found).filter(([, message]) => message).map(([field, message]) => ({ field: `${group}.${id}.${field}`, message }))
}

/** DB가 세는 크기. jsonb를 글로 쓰면 쌍점과 쉼표 뒤에 빈칸이 하나씩 붙는다. */
export function storedBytes(content) {
  const gaps = part => {
    if (!part || typeof part !== 'object') return 0
    const inside = Object.values(part), commas = Math.max(0, inside.length - 1)
    return inside.reduce((sum, one) => sum + gaps(one), commas + (Array.isArray(part) ? 0 : inside.length))
  }
  return new TextEncoder().encode(JSON.stringify(content)).length + gaps(content)
}

/** @returns {{ field: string, message: string }[]} */
export function sightErrors(content) {
  const errors = []
  for (const group of groups) {
    const rows = content?.[group]
    if (!Array.isArray(rows) || !rows.every(isRow) || new Set(rows.map(row => row.id)).size !== rows.length) errors.push({ field: group, message: '항목마다 번호와 고친 칸이 하나씩 있어야 합니다.' })
    else errors.push(...rows.flatMap(row => rowErrors(group, row)))
  }
  if (!errors.length && storedBytes(sightsFrom(content)) > limits.bytes) errors.push({ field: 'list', message: `고친 목록이 ${limits.bytes.toLocaleString('en-US')}바이트를 넘습니다. 지난 행사의 고침과 숨김을 원래대로 돌리세요.` })
  return errors
}

/** 글의 앞뒤 빈칸을 뺀 값. */
export const tidy = value => typeof value === 'string' ? value.trim() : isPlain(value) ? Object.fromEntries(Object.entries(value).map(([key, text]) => [key, text.trim()])) : value
/** 저장하고 읽는 모양. 모르는 칸과 모양이 틀린 칸은 버리고, 남은 것이 없는 줄은 뺀다. */
export function sightsFrom(content) {
  return Object.fromEntries(groups.map(group => [group, (Array.isArray(content?.[group]) ? content[group] : []).filter(isRow).map(({ id, own, hidden, set }) => ({
    id, ...own && { own }, ...hidden && { hidden },
    set: Object.fromEntries(Object.entries(shapes[group]).filter(([field, fits]) => set[field] !== undefined && fits(set[field])).map(([field]) => [field, tidy(set[field])])),
  })).filter(({ own, hidden, set }) => own || hidden || Object.keys(set).length)]))
}
