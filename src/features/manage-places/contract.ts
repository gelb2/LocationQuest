export interface PlaceDetails {
  name: string
  kind: string
  areaCode: string
  address: string
  source: { provider: string; reuseScope: string; externalId?: string; url?: string }
  entrances: { id?: string; label: string; latitude: number; longitude: number }[]
  items?: { id?: string; name: string; unit: string; priceKrw: number; observedAt: string; validUntil: string }[]
}

export interface PlaceTarget {
  placeId: string
  baseVersionId: string
}

export const placeOperationLabel: Record<string, string> = { create: '새 장소', update: '장소 수정', close: '폐점' }

export const placeStateLabel: Record<string, string> = {
  submitted: '검수 대기', published: '공개', rejected: '반려', revision_requested: '보완 요청',
}

export function placeTime(iso: string) {
  return new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 16)
}

/** A public place that a new source version dropped or changed, with what pausing it would touch. */
export interface AffectedPlace {
  placeId: string
  versionId: string
  name: string
  change: 'removed' | 'changed'
  paused: boolean
  courses: string[]
  open: number
}
