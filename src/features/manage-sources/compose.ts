// 정본: [코스 조합기](../../../SOURCE-PIPELINE-CANON.md#코스-조합기)
import 'server-only'
import { createHash } from 'node:crypto'
import { walk } from '@/entities/quest/walk'

export { difficultyOf as courseDifficulty }

/** A public place the composer may use: its first checked entrance and its kind. */
export interface ComposablePlace {
  placeId: string; versionId: string; entranceId: string; name: string; kind: string; latitude: number; longitude: number
}

export interface CompositionRequest {
  /** Minutes the whole course may take: walking at 63 m a minute and 2 minutes at each place. */
  minutes: number
  /** Place kinds to use. Empty means every kind. */
  kinds: string[]
  /** Largest share of bus stops, at most a half. */
  stopShare: number
  /** The same seed and places give the same course. */
  seed: string
  /** Places in the course, at most. */
  most: number
}

export interface ComposedStop extends ComposablePlace { walkMeters: number }

export interface Composition {
  stops: ComposedStop[]
  minutes: number
  difficulty: '쉬움' | '보통' | '어려움'
  left: { kind: number; stops: number; time: number }
}

const stopKind = '버스정류장'
const straight = (a: ComposablePlace, b: ComposablePlace) =>
  Math.hypot((a.latitude - b.latitude) * 111_000, (a.longitude - b.longitude) * 111_320 * Math.cos(a.latitude * Math.PI / 180))

export const difficultyOf = (minutes: number): Composition['difficulty'] => minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움'

/**
 * A course from the rules alone: the seed picks the first place that is not a bus stop, then each next place is the nearest one
 * left that keeps bus stops within the share. It stops before the first walk that would take the course over the time.
 * Walking is measured on the walk grid, which the caller has made ready.
 */
export function composeCourse(places: ComposablePlace[], request: CompositionRequest): Composition {
  const wanted = places.filter(place => !request.kinds.length || request.kinds.includes(place.kind))
  const left = { kind: places.length - wanted.length, stops: 0, time: 0 }
  const starts = wanted.filter(place => place.kind !== stopKind).sort((a, b) => a.placeId.localeCompare(b.placeId))
  if (!starts.length) return { stops: [], minutes: 0, difficulty: '쉬움', left }
  const first = starts[createHash('sha256').update(request.seed).digest().readUInt32BE(0) % starts.length]
  const stops: ComposedStop[] = [{ ...first, walkMeters: 0 }]
  let minutes = 2, open = wanted.filter(place => place.placeId !== first.placeId)
  while (stops.length < request.most && open.length) {
    const here = stops.at(-1)!
    const stopsSoFar = stops.filter(stop => stop.kind === stopKind).length
    const allowed = open.filter(place => place.kind !== stopKind || stopsSoFar + 1 <= request.stopShare * (stops.length + 1))
    if (!allowed.length) break
    const next = allowed.reduce((best, place) => straight(here, place) < straight(here, best) ? place : best)
    const meters = Math.round(walk(here, next).meters / 10) * 10
    const added = meters / 63 + 2
    if (minutes + added > request.minutes) { left.time = 1; break }
    stops.push({ ...next, walkMeters: meters })
    minutes += added
    open = open.filter(place => place.placeId !== next.placeId)
  }
  left.stops = wanted.filter(place => place.kind === stopKind && !stops.some(stop => stop.placeId === place.placeId)).length
  const rounded = Math.max(5, Math.ceil(minutes / 5) * 5)
  return { stops, minutes: rounded, difficulty: difficultyOf(rounded), left }
}
