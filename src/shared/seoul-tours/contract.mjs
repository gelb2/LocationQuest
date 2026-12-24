// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절) · [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 일반모드의 관광코스 목록에서 운영자가 고치는 칸: 코스의 순서, 공개, 이름, 소개, 기간, 장소의 순서. 장소를 더하거나 빼지는 않는다.
import tours from './tours.mjs'

export { tours }
export const limits = { title: 40, intro: 80 }
const known = new Map(tours.map(tour => [tour.id, tour]))
const text = (value, most, least) => typeof value === 'string' && value === value.trim() && value.length >= least && value.length <= most && !/[\u0000-\u001f\u007f]/u.test(value)
const isDay = value => value === '' || typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value)

export const defaults = { tours: tours.map(({ id, title, stops }) => ({ id, title, intro: '', shown: true, from: '', until: '', stops: [...stops] })) }

const sameStops = (id, value) => Array.isArray(value) && value.length === known.get(id).stops.length && known.get(id).stops.every(name => value.includes(name))
/** 자치구가 공개한 순서 그대로인지. */
export const inOrder = ({ id, stops }) => known.get(id).stops.every((name, index) => stops[index] === name)

/** 칸마다 틀린 까닭. 맞으면 없다. */
const checks = {
  title: value => text(value, limits.title, 1) ? undefined : `이름은 1~${limits.title}자다`,
  intro: value => text(value, limits.intro, 0) ? undefined : `소개는 ${limits.intro}자까지다`,
  shown: value => typeof value === 'boolean' ? undefined : '공개 여부를 고른다',
  from: value => isDay(value) ? undefined : '시작일을 다시 고른다',
  until: value => isDay(value) ? undefined : '종료일을 다시 고른다',
  stops: (value, id) => sameStops(id, value) ? undefined : '코스의 장소를 한 번씩 넣는다',
}

/** @returns {{ field: string, message: string }[]} */
export function tourErrors(content) {
  const rows = content?.tours
  if (!Array.isArray(rows) || rows.length !== tours.length || new Set(rows.map(row => row?.id)).size !== tours.length || rows.some(row => !known.has(row?.id)))
    return [{ field: 'tours', message: `코스 ${tours.length}개를 한 번씩 넣는다` }]
  return rows.flatMap(row => [
    ...Object.entries(checks).map(([field, check]) => ({ field: `${row.id}.${field}`, message: check(row[field], row.id) ?? '' })),
    { field: row.id + '.until', message: row.from && row.until && row.from > row.until ? '종료일이 시작일보다 빠르다' : '' },
  ]).filter(error => error.message)
}

/** 저장하는 모양. 모르는 칸은 버린다. */
export const storedTours = ({ tours: rows }) => ({ tours: rows.map(({ id, title, intro, shown, from, until, stops }) => ({ id, title, intro, shown, from, until, stops })) })

/** 화면이 쓰는 목록. 모르는 코스와 틀린 칸은 버리고, 저장한 값에 없는 코스는 뒤에 붙인다. */
export function toursFrom(content) {
  const given = Array.isArray(content?.tours) ? content.tours : [], seen = new Set(), rows = []
  for (const row of given) {
    const kept = defaults.tours.find(tour => tour.id === row?.id)
    if (!kept || seen.has(kept.id)) continue
    seen.add(kept.id)
    rows.push({ ...kept, ...Object.fromEntries(Object.entries(checks).filter(([field, check]) => !check(row[field], kept.id)).map(([field]) => [field, row[field]])) })
  }
  return { tours: [...rows, ...defaults.tours.filter(tour => !seen.has(tour.id))] }
}

/** 한국 날짜 `day` 에 목록에 보이는 코스인지. 시작일과 종료일을 포함한다. */
export const openOn = ({ shown, from, until }, day) => shown && (!from || day >= from) && (!until || day <= until)
