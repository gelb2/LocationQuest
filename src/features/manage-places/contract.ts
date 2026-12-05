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

/** What a public place has, where it came from and whether someone checked it on site. */
export interface PlaceFeature {
  id: string
  kind: 'facility' | 'stream' | 'stop_number' | 'view' | 'sunset'
  value: string
  source: string
  status: 'unverified' | 'location_matched' | 'second_source' | 'field_check'
  /** The files it was read from: dataset number, title, record and SHA-256. None for a feature added on site. */
  sources: { dataset: string; title: string; record: string; sha256: string }[]
  checkedAt: string | null
  checkedBy: string | null
  checkNote: string | null
  revision: number
}

export const featureKindLabel: Record<PlaceFeature['kind'], string> = {
  facility: '시설', stream: '옆을 흐르는 하천', stop_number: '정류장 표지 번호', view: '내려다보이는 것', sunset: '노을 대상',
}
