// 정본: [지도 코스 조절](../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 화면에서 고치는 목록의 계산. 장소는 늘 이름과 자리로 들고, 두 장소 사이의 길은 따로 모아 두었다가 저장할 때 붙인다.
import { blankTour, defaults, isOwn, type Spot, type Stop, type Tour, type TourList, type Walk } from '@/shared/seoul-tours/contract.mjs'
import type { TourPlaces } from '@/shared/seoul-tours/route.mjs'

export type Reason = 'none' | 'far' | 'cut' | 'rough' | 'lost'
/** 두 자리마다 찾은 길이나 찾지 못한 까닭. */
export type Walks = Record<string, Walk | { reason: Reason }>
export interface Draft extends Omit<Tour, 'stops'> { stops: Stop[] }

const same = (a: Spot, b: Spot) => a.name === b.name && a.at[0] === b.at[0] && a.at[1] === b.at[1]
export const pairKey = (from: Spot, to: Spot) => `${from.at.join(',')}>${to.at.join(',')}`
/** 두 장소가 한 저장소 코스에 함께 있어 만들어 둔 길을 쓰는지. */
export const isBuilt = (places: TourPlaces[], from: Spot, to: Spot) => places.some(({ stops }) => [from, to].every(spot => stops.some(stop => same(stop, spot))))
export const pairs = (stops: Stop[]) => stops.slice(1).map((to, index): [Stop, Stop] => [stops[index], to])

const placed = ({ name, at, words }: Stop): Stop => ({ name, at, ...(words && { words }) })
function draftOf(tour: Tour, places: TourPlaces[]): Draft {
  const own = places.find(place => place.id === tour.id)?.stops ?? []
  const stops = (tour.stops as (string | Stop)[]).map(stop => typeof stop === 'string' ? own.find(({ name }) => name === stop) : stop).filter((stop): stop is Stop => Boolean(stop))
  return { ...tour, stops: stops.map(placed) }
}
export const draftsOf = (list: TourList, places: TourPlaces[]) => list.tours.map(tour => draftOf(tour, places))
export const newDraft = (): Draft => ({ ...blankTour('own-' + crypto.randomUUID().slice(0, 8)), stops: [] })

/** 저장소가 정한 코스. 지운 코스를 되살리거나 자치구 순서로 돌릴 때 쓴다. */
export function originalOf(id: string, places: TourPlaces[]) {
  const tour = defaults.tours.find(one => one.id === id)
  return tour && draftOf(tour, places)
}
export const inOriginalOrder = (tour: Draft, places: TourPlaces[]) => {
  const own = places.find(place => place.id === tour.id)?.stops
  return !own || own.length === tour.stops.length && own.every((stop, index) => same(stop, tour.stops[index]))
}

/** 저장한 목록에 든 길. */
export const walksIn = (list: TourList): Walks => Object.fromEntries(list.tours.flatMap(({ stops }) => pairs((stops as (string | Stop)[]).filter((stop): stop is Stop => typeof stop !== 'string')))
  .flatMap(([from, to]) => to.path && to.metres !== undefined ? [[pairKey(from, to), { path: to.path, metres: to.metres }]] : []))

/** 두 장소 사이에 찾아 둔 길. 거꾸로 찾아 둔 길이 있으면 뒤집어 쓴다. */
export function walkOf(walks: Walks, from: Spot, to: Spot): Walks[string] | undefined {
  const back = walks[pairKey(to, from)]
  return walks[pairKey(from, to)] ?? (back && 'path' in back ? { path: back.path.toReversed(), metres: back.metres } : undefined)
}
/** 아직 길을 찾지 않은 두 장소. 같은 두 자리는 한 번만 넣는다. */
export function missingPairs(tours: Draft[], places: TourPlaces[], walks: Walks) {
  const found = new Map<string, [Stop, Stop]>()
  for (const [from, to] of tours.flatMap(tour => pairs(tour.stops))) if (!isBuilt(places, from, to) && !walkOf(walks, from, to) && !found.has(pairKey(to, from))) found.set(pairKey(from, to), [from, to])
  return [...found.values()]
}

/** 앞뒤 빈칸을 뗀 글. */
const tidy = <Value,>(value: Value): Value => (typeof value === 'string' ? value.trim() : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, tidy(one)])) : value) as Value

/** 서버로 보내는 목록. 저장소에 없는 길만 붙인다. */
export function sending(tours: Draft[], removed: string[], places: TourPlaces[], walks: Walks): TourList {
  const rows = tours.map(tour => ({ ...tour, title: tidy(tour.title), intro: tidy(tour.intro), ...(tour.words && { words: tidy(tour.words) }), stops: tour.stops.map((stop, index, all) => {
    const walk = index && !isBuilt(places, all[index - 1], stop) ? walkOf(walks, all[index - 1], stop) : undefined
    return walk && 'path' in walk ? { ...stop, ...walk } : stop
  }) }))
  return { tours: rows, ...(removed.length ? { removed } : {}) }
}

/** 지운 저장소 코스만 저장한다. 지운 새 코스는 화면을 닫을 때까지만 되살릴 수 있다. */
export const removedIds = (gone: Draft[]) => gone.filter(tour => !isOwn(tour.id)).map(tour => tour.id)
