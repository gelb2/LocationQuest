// 정본: [행사와 명소 고치기](../../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
// 화면에서 고치는 동안의 목록. 모은 값과 같아진 칸은 고친 것에서 빼고, 남은 고침이 없는 줄은 지운다.
import { groups, tidy, tongues, type SightList, type SightRow, type Tongue } from '../../../shared/seoul-sights/contract.mjs'
import { nameField, wordsOf, type SightBook, type SightEntry, type SightGroup, type Words } from '../../../shared/seoul-sights/overlay.mjs'

/** 화면의 한 줄. 모은 항목이면 `entry`가, 고치거나 직접 넣었으면 `row`가 있다. */
export interface Item {
  group: SightGroup; id: string; entry?: SightEntry; row?: SightRow
  name: string; place: string; start: string; end: string; own: boolean; edited: boolean; hidden: boolean; past: boolean
  /** 고친 뒤 모은 자료에서 빠진 항목. 다시 들어오면 고침이 그대로 적용된다. */
  lost: boolean
  words: string
}
export type ItemState = '' | 'own' | 'edited' | 'hidden' | 'past'

type Place = { group: SightGroup; id: string; entry?: SightEntry; row?: SightRow }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** 모은 자료에서 그 칸의 값. 고친 것은 보지 않는다. */
export const collected = (entry: SightEntry | undefined, field: string): unknown => entry?.[field as keyof SightEntry]

/** 칸의 지금 값. 고친 값이 없으면 모은 값이고, 둘 다 없으면 빈 글이다. */
export function valueOf({ entry, row }: Pick<Place, 'entry' | 'row'>, field: string): unknown {
  const set = row?.set[field]
  if (set !== undefined) return set
  const found = collected(entry, field)
  return found === undefined ? '' : found
}
export function saidOf({ entry, row }: Pick<Place, 'entry' | 'row'>, field: string, tongue: Tongue): string {
  return (row?.set[field] as Words | undefined)?.[tongue] ?? wordsOf(collected(entry, field))[tongue] ?? ''
}

function change(list: SightList, group: SightGroup, id: string, next: (row: SightRow) => SightRow): SightList {
  const known = list[group].some(row => row.id === id)
  const rows = (known ? list[group].map(row => row.id === id ? next(row) : row) : [...list[group], next({ id, set: {} })])
    .filter(({ own, hidden, set }) => own || hidden || Object.keys(set).length)
  return { ...list, [group]: rows }
}
const without = (set: Record<string, unknown>, field: string) => Object.fromEntries(Object.entries(set).filter(([name]) => name !== field))

export function setValue(list: SightList, { group, id, entry }: Place, field: string, value: unknown): SightList {
  const found = collected(entry, field), back = entry && same(value, found === undefined ? '' : found)
  return change(list, group, id, row => ({ ...row, set: back ? without(row.set, field) : { ...row.set, [field]: value } }))
}
export function setSaid(list: SightList, { group, id, entry }: Place, field: string, tongue: Tongue, text: string): SightList {
  const back = entry && text === (wordsOf(collected(entry, field))[tongue] ?? '')
  return change(list, group, id, row => {
    const { [tongue]: _, ...others } = (row.set[field] ?? {}) as Words, said = back ? others : { ...others, [tongue]: text }
    return { ...row, set: Object.keys(said).length ? { ...row.set, [field]: said } : without(row.set, field) }
  })
}
export const setHidden = (list: SightList, { group, id }: Place, hidden: boolean): SightList =>
  change(list, group, id, ({ hidden: _, ...row }) => hidden ? { ...row, hidden } : row)
/** 고친 칸을 모두 모은 값으로 되돌린다. 숨김은 그대로 둔다. */
export const restored = (list: SightList, { group, id }: Place): SightList => change(list, group, id, row => ({ ...row, set: {} }))
export const removed = (list: SightList, { group, id }: Place): SightList => ({ ...list, [group]: list[group].filter(row => row.id !== id) })

export function added(list: SightList, group: SightGroup, today: string): { list: SightList; id: string } {
  const id = 'own-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => (byte % 36).toString(36)).join('')
  const set = group === 'events' ? { kind: 'event', start: today, end: today } : { kind: 'sight' }
  return { id, list: { ...list, [group]: [{ id, own: true, set }, ...list[group]] } }
}

/** 위도와 경도를 적은 글. 다 적지 못한 글은 그대로 두어 저장 전 검사가 알린다. */
function spot(value: unknown) {
  const found = typeof value === 'string' && /^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/u.exec(value)
  return found ? [Number(found[1]), Number(found[2])] : value
}
/** 높은 금액을 비우면 낮은 금액과 같다. */
const fee = (value: unknown) => Array.isArray(value) && value.length === 2 && !Number.isFinite(value[1]) ? [value[0], value[0]] : value

const isWords = (value: unknown): value is Words => typeof value === 'object' && value !== null && !Array.isArray(value)
/** 직접 넣은 것에는 비울 모은 값이 없다. 적지 않은 언어와 칸은 저장하지 않는다. */
const filled = (value: unknown) => isWords(value) ? Object.fromEntries(Object.entries(value).filter(([, text]) => text)) : value
const blank = (value: unknown) => value === '' || isWords(value) && !Object.keys(value).length

/** 저장할 모양. 화면에 적은 자리와 금액을 숫자로 바꾸고 앞뒤 빈칸을 뺀다. 모은 자리와 같아진 자리는 고침에서 뺀다. */
export function sending(list: SightList, book?: SightBook): SightList {
  const made = {} as SightList
  for (const group of groups) {
    const known = new Map((book?.[group] ?? []).map(entry => [entry.id, entry]))
    made[group] = list[group].map(row => ({ ...row, set: Object.fromEntries(Object.entries(row.set)
      .map(([field, value]) => [field, field === 'at' ? spot(value) : field === 'fee' ? fee(value) : row.own ? filled(tidy(value)) : tidy(value)] as const)
      .filter(([field, value]) => row.own ? !blank(value) : field !== 'at' || !same(value, known.get(row.id)?.at))) }))
      .filter(({ own, hidden, set }) => own || hidden || Object.keys(set).length)
  }
  return made
}

/** 고친 차례와 상관없이 같은 고침인지 본다. */
export function sameList(a: SightList, b: SightList) {
  const sorted = (_: string, value: unknown) => isWords(value) ? Object.fromEntries(Object.entries(value).sort(([one], [other]) => one < other ? -1 : 1)) : value
  const plain = (list: SightList) => JSON.stringify(groups.map(group => [...list[group]].sort((one, other) => one.id < other.id ? -1 : 1)), sorted)
  return plain(a) === plain(b)
}

/** 화면에 보일 줄. 직접 넣은 것, 모은 것, 모은 자료에서 빠진 고침의 차례이고 행사가 명소보다 앞이다. 모은 자료를 아직 받지 못했으면 고친 것만 있다. */
export function itemsOf(list: SightList, book: SightBook | undefined, today: string): Item[] {
  return groups.flatMap(group => {
    const entries = book?.[group] ?? [], rows = new Map(list[group].map(row => [row.id, row])), known = new Set(entries.map(({ id }) => id))
    const item = (id: string, entry?: SightEntry, row?: SightRow): Item => {
      const at = { entry, row }, end = String(valueOf(at, 'end'))
      const said = (field: string) => tongues.map(tongue => saidOf(at, field, tongue)).filter(Boolean)
      return { group, id, entry, row, name: saidOf(at, nameField[group], 'ko'), place: group === 'events' ? saidOf(at, 'place', 'ko') : '', start: String(valueOf(at, 'start')), end,
        own: Boolean(row?.own), edited: Boolean(row && !row.own && Object.keys(row.set).length), hidden: Boolean(row?.hidden), past: group === 'events' && end !== '' && end < today,
        lost: Boolean(book && row && !row.own && !entry), words: [id, ...said(nameField[group]), ...group === 'events' ? said('place') : []].join('\n').toLowerCase() }
    }
    return [
      ...list[group].filter(row => row.own).map(row => item(row.id, undefined, row)),
      ...entries.map(entry => item(entry.id, entry, rows.get(entry.id))),
      ...list[group].filter(row => !row.own && !known.has(row.id)).map(row => item(row.id, undefined, row)),
    ]
  })
}

export function matches(item: Item, { group, state, words }: { group: SightGroup | ''; state: ItemState; words: string }) {
  const wanted = words.trim().toLowerCase()
  return (!group || item.group === group) && (!state || item[state]) && (!wanted || item.words.includes(wanted))
}
