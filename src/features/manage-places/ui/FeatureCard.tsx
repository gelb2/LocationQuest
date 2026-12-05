import type { CheckPlace, PlaceFeature } from '../contract'
import { featureKindLabel, featureQuestion, featureStatusLabel, featureWaiting } from '../contract'
import { FieldCheckForm } from './FieldCheck'

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })

/** What was decided on site: outcome, when, who, the distance, why, and the photo with its SHA-256. */
function Decision({ feature }: { feature: PlaceFeature }) {
  const check = feature.check
  if (!check) return <div>{[featureStatusLabel[feature.status], feature.checkedAt && when.format(new Date(feature.checkedAt)),
    feature.checkedBy && '담당 ' + feature.checkedBy, feature.checkNote, '사진 기록 없음'].filter(Boolean).join(' · ')}</div>
  const photo = `/api/admin/feature-checks/${check.id}/photo`
  return <>
    <div className={feature.status === 'field_check' ? 'state approved' : 'state failed'}>{featureStatusLabel[feature.status]}</div>
    <div>{`${when.format(new Date(check.at))} · 담당 ${check.by} · 촬영 지점 ${check.distanceM}m`}</div>
    {(check.seen || check.note) && <div>{[check.seen && '현장 값 ' + check.seen, check.note && (check.outcome === 'confirmed' ? '메모 ' : '사유 ') + check.note]
      .filter(Boolean).join(' · ')}</div>}
    <div><a href={photo}><img src={photo + '?size=small'} alt={`${feature.value} 현장 확인 사진`} width={160} loading="lazy" /></a></div>
    <div>{`사진 SHA-256 ${check.sha256.slice(0, 12)}`}</div>
  </>
}

/** One feature of a place: where it came from and either the field check to do or what was decided. `heading` names the place in lists of
 * several places. */
export function FeatureCard({ place, feature, heading }: { place: CheckPlace; feature: PlaceFeature; heading?: string }) {
  const waiting = featureWaiting(feature.status)
  return <li>
    {heading && <div><a href={'/admin/places/' + place.id}>{heading}</a></div>}
    <strong>{waiting ? featureQuestion(feature.kind, feature.value) : `${featureKindLabel[feature.kind]} · ${feature.value}`}</strong>
    {waiting && <div>{`${featureKindLabel[feature.kind]} · ${featureStatusLabel[feature.status]} · 현장 확인 전`}</div>}
    {feature.sources.map(file => <div key={file.dataset + file.record}>{`${file.title} · ${file.record} · SHA-256 ${file.sha256.slice(0, 12)}`}</div>)}
    {!waiting ? <Decision feature={feature} /> : place.spots.length
      ? <FieldCheckForm place={place.id} feature={feature.id} revision={feature.revision} spots={place.spots} />
      : <p>검수한 입구가 없어 현장 확인을 할 수 없습니다.</p>}
  </li>
}
