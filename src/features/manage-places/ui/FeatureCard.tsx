import type { CheckPlace, PlaceFeature } from '../contract'
import { featureKindLabel, featureQuestion, featureStatusLabel, featureWaiting } from '../contract'
import { FieldCheckForm } from './FieldCheck'

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })

/** What was decided on site: outcome, when, who, the distance, why and the photo. `sha` adds the photo's SHA-256 line. */
function Decision({ feature, sha }: { feature: PlaceFeature; sha: boolean }) {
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
    {sha && <div>{`사진 SHA-256 ${check.sha256.slice(0, 12)}`}</div>}
  </>
}

/**
 * One feature of a place. On the field screens (the default) the question and its button, or what was decided, come first and the files
 * it came from fold under `근거 자료`. `open` keeps the files in view, for the source differences where they are the point. `heading`
 * names the place in lists of several places.
 */
export function FeatureCard({ place, feature, heading, open = false }: { place: CheckPlace; feature: PlaceFeature; heading?: string; open?: boolean }) {
  const waiting = featureWaiting(feature.status)
  const files = feature.sources.map(file => <div key={file.dataset + file.record}>{`${file.title} · ${file.record} · SHA-256 ${file.sha256.slice(0, 12)}`}</div>)
  const action = !waiting ? <Decision feature={feature} sha={open} /> : place.spots.length
    ? <FieldCheckForm place={place.id} feature={feature.id} revision={feature.revision} spots={place.spots} />
    : <p>검수한 입구가 없어 현장 확인을 할 수 없습니다.</p>
  return <li>
    {heading && <div><a href={'/admin/places/' + place.id}>{heading}</a></div>}
    <strong>{waiting ? featureQuestion(feature.kind, feature.value) : `${featureKindLabel[feature.kind]} · ${feature.value}`}</strong>
    {waiting && feature.recheck && <div className="state">{`새 판본${feature.recheck.dataDate ? ' ' + feature.recheck.dataDate : ''}: ${feature.recheck.change}`}</div>}
    {open ? <>
      {waiting && <div>{`${featureKindLabel[feature.kind]} · ${featureStatusLabel[feature.status]} · 현장 확인 전`}</div>}
      {files}
      {action}
    </> : <>
      {action}
      <details>
        <summary>근거 자료</summary>
        {waiting && <div>{`${featureKindLabel[feature.kind]} · ${featureStatusLabel[feature.status]}`}</div>}
        {files.length ? files : <div>읽어 온 파일 없음</div>}
        {feature.check && <div>{`사진 SHA-256 ${feature.check.sha256.slice(0, 12)}`}</div>}
      </details>
    </>}
  </li>
}
