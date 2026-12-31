// 정본: [행사와 명소 고치기](../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기) · [지도의 서울 행사](../../../design/UI-CANON.md#지도의-서울-행사)
// 날마다 모은 행사와 명소(지도의 '가 볼 곳') 위에 운영자가 고친 것을 덧씌운다. 게임과 운영 화면이 함께 쓴다.
// 한 줄은 { id, own?, hidden?, set } 이다. own은 직접 넣은 것, set은 고친 칸이다. 네 언어의 글은 고친 언어만 있고, 빈 글은 그 칸이나 그 언어를 비운다.

const isText = value => typeof value === 'string'
const isWords = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(isText)
const isDay = value => isText(value) && /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
const isAt = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
const isLink = value => value === '' || isText(value) && /^https?:\/\/[^\s"<>]+$/iu.test(value)
function isPlaceLink(value) {
  if (value === '') return true
  if (!isLink(value)) return false
  try { return Boolean(new URL(value).hostname) }
  catch { return false }
}
const isLinks = value => isWords(value) && Object.values(value).every(isPlaceLink)
/** 빈 글은 적지 않음, 빈 목록은 무료, null은 금액을 모르는 유료다. */
const isFee = value => value === '' || value === null
  || Array.isArray(value) && (value.length === 0 || value.length === 2 && value.every(won => Number.isInteger(won) && won >= 0) && value[0] <= value[1])

/** 칸마다 게임이 읽을 수 있는 모양. 여기 없는 칸은 건너뛴다. */
export const shapes = {
  events: { kind: isText, title: isWords, place: isWords, start: isDay, end: isDay, hours: isText, fee: isFee, at: isAt, link: isLink },
  places: { kind: isText, name: isWords, at: isAt, hours: isWords, closed: isWords, link: isLinks },
}
export const nameField = { events: 'title', places: 'name' }

/** 한국어가 없으면 칸을 비우고, 비운 언어는 뺀다. 지도는 빠진 언어에 한국어를 보인다. */
const written = said => said.ko ? Object.fromEntries(Object.entries(said).filter(([, text]) => text)) : undefined
/** 한 언어로만 적힌 모은 글은 한국어로 본다. */
export const wordsOf = said => isText(said) ? { ko: said } : isWords(said) ? said : {}
const whole = (group, entry) => Boolean(entry[nameField[group]]?.ko) && isAt(entry.at) && (group === 'places' || isDay(entry.start) && isDay(entry.end) && entry.start <= entry.end)

/** 항목 하나에 고친 칸을 덧씌운다. 틀린 칸이 있거나 이름·자리·기간이 온전하지 않으면 없다. */
export function laidOver(group, entry, set = {}) {
  if (!set || typeof set !== 'object') return undefined
  const made = { ...entry }
  for (const [field, fits] of Object.entries(shapes[group])) {
    const value = set[field]
    if (value === undefined) continue
    if (!fits(value)) return undefined
    if (isWords(value)) {
      const said = { ...wordsOf(made[field]), ...value }
      // 명소 원문은 언어별 주소와 명시적으로 비운 칸을 그대로 둔다.
      made[field] = field === 'link' ? said : written(said)
    } else made[field] = value
    if (made[field] === undefined || made[field] === '') delete made[field]
  }
  if (group === 'events' && set.link !== undefined) delete made.links
  return whole(group, made) ? made : undefined
}

function laidList(group, entries, rows) {
  if (!Array.isArray(rows)) return entries
  const known = new Set(entries.map(({ id }) => id)), changes = new Map(rows.filter(row => isText(row?.id)).map(row => [row.id, row]))
  return [
    ...entries.flatMap(entry => {
      const row = changes.get(entry.id)
      if (!row || row.own) return [entry]
      return row.hidden ? [] : [laidOver(group, entry, row.set) ?? entry]
    }),
    ...[...changes.values()].filter(row => row.own && !row.hidden && !known.has(row.id)).flatMap(row => laidOver(group, { id: row.id }, row.set) ?? []),
  ]
}

/** 모은 목록에 덧씌운 목록. 고친 것이 틀린 항목은 모은 그대로 두고, 직접 넣은 것이 틀리면 그 항목만 뺀다. 모은 목록에 없는 항목의 고침은 건너뛴다. */
export const withOverlay = (book, content) => content
  ? { ...book, events: laidList('events', book.events, content.events), places: laidList('places', book.places, content.places) } : book
