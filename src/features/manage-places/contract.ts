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

/** What a public place has, where it came from and whether someone checked it on site. [현장 확인](../../../SOURCE-PIPELINE-CANON.md#현장-확인) */
export interface PlaceFeature {
  id: string
  kind: 'facility' | 'stream' | 'stop_number' | 'view' | 'sunset'
  value: string
  status: 'unverified' | 'location_matched' | 'second_source' | 'field_check' | 'mismatch' | 'absent'
  revision: number
  /** The files it was read from: dataset number, title, record and SHA-256. None for a feature added on site. */
  sources: { dataset: string; title: string; record: string; sha256: string }[]
  /** When and by whom it was decided on site, and the note. A facility chosen at a candidate's field-check approval has no photo. */
  checkedAt: string | null
  checkedBy: string | null
  checkNote: string | null
  /** The latest field check: outcome, why, the value seen for a mismatch, the distance to the photo point and the photo's SHA-256. */
  check: { id: string; outcome: 'confirmed' | 'mismatch' | 'absent'; note: string | null; seen: string | null; distanceM: number
    sha256: string; at: string; by: string } | null
  /** While it waits again: what a new source file changed, the file's data date and when it was put back. */
  recheck: { change: string; dataDate: string | null; title: string; at: string } | null
}

/** A public place with its reviewed entrances (photo points) and features. */
export interface CheckPlace {
  id: string
  name: string
  address: string | null
  spots: { label: string; latitude: number; longitude: number }[]
  features: PlaceFeature[]
}

/** An open course, or `none` for public places in no open course, with its places' features by state. */
export interface CheckCourse { id: string; title: string | null; waiting: number; checked: number; differ: number }

export interface CheckBoard { title: string | null; places: CheckPlace[]; total: number; next: string | null }

export interface SourceDifference { placeId: string; place: string; feature: PlaceFeature }

export const featureWaiting = (status: PlaceFeature['status']) => ['unverified', 'location_matched', 'second_source'].includes(status)

export const featureStatusLabel: Record<PlaceFeature['status'], string> = {
  unverified: '자료만', location_matched: '위치 일치(값은 한 자료)', second_source: '두 자료 일치', field_check: '현장 확인',
  mismatch: '현장과 다름', absent: '현장에 없음',
}

/** What the place administrator looks for at the photo point. */
export function featureQuestion(kind: PlaceFeature['kind'], value: string) {
  if (kind === 'stop_number') return `정류장 표지판의 번호가 ${value}인가?`
  if (kind === 'stream') return `다리 아래 하천 이름이 ${value}인가?`
  if (kind === 'facility') return `촬영 지점에서 ${value}${josa(value, '이', '가')} 보이는가?`
  if (kind === 'view') return `촬영 지점에서 아래쪽 ${value}${josa(value, '이', '가')} 보이는가?`
  return `촬영 지점에서 서쪽 하늘과 ${value}${josa(value, '이', '가')} 함께 보이는가?`
}

function josa(word: string, closed: string, open: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 ? closed : open
}

export const featureKindLabel: Record<PlaceFeature['kind'], string> = {
  facility: '시설', stream: '옆을 흐르는 하천', stop_number: '정류장 표지 번호', view: '내려다보이는 것', sunset: '노을 대상',
}

/**
 * A feature whose record a new source snapshot dropped or changed. `renumbered` is the new record of the same kind and name within 15 m,
 * `moved` the metres between the two records, `marked` who put it back to waiting with this snapshot.
 * [새 판본이 바꾼 장소 특징](../../../SOURCE-PIPELINE-CANON.md#새-판본이-바꾼-장소-특징)
 */
export interface FeatureChange {
  featureId: string
  placeId: string
  place: string
  kind: PlaceFeature['kind']
  value: string
  status: PlaceFeature['status']
  revision: number
  record: string
  oldName: string | null
  freshName: string | null
  inFresh: boolean
  moved: number | null
  renumbered: string | null
  facilityGone: boolean
  /** Open courses whose missions at the place use the value: a feature mission, or the value in the entrance or the mission text. */
  courses: string[]
  marked: { at: string; by: string } | null
  change: string
}

/** What changed, in the words the screens and the recheck record use. */
export function featureChangeText(change: Pick<FeatureChange, 'kind' | 'value' | 'record' | 'oldName' | 'freshName' | 'inFresh' | 'moved' | 'renumbered' | 'facilityGone'>) {
  if (!change.inFresh) {
    if (!change.renumbered) return `새 판본에 없음(${change.record})`
    return change.kind === 'stop_number' && change.renumbered.startsWith('bus/') ? `번호 ${change.value} → ${change.renumbered.slice(4)}`
      : `원본 번호 ${change.record} → ${change.renumbered}`
  }
  return [change.oldName !== change.freshName && `이름 ${change.oldName} → ${change.freshName}`,
    change.moved !== null && change.moved > 15 && `위치 ${change.moved}m 이동`,
    change.facilityGone && `시설 목록에서 ${change.value} 빠짐`].filter(Boolean).join(' · ')
}
