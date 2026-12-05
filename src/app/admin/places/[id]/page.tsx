import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { AddFeatureForm, CheckFeatureForm, ClosePlaceForm, featureKindLabel, PlaceAvailabilityForm, PlaceForm } from '@/features/manage-places'
import { editablePlace, placeFeatures, placeHistory } from '@/features/manage-places/web.server'
import { OutdatedCourses } from '@/features/manage-quests'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { missingPlaces } from '@/features/manage-sources/web.server'
import { skipReasonsLabel } from '@/entities/quest/contract'
import { placeSkips } from '@/entities/quest/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { inputOwner } from '@/features/operator-accounts/web.server'
import { hasRole, readActor } from '@/shared/server/auth'

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })

export default async function EditPlace({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; from?: string }>
}) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const { saved, from } = await searchParams
  let place
  try {
    place = await editablePlace(requireUuid((await params).id), true, from ? requireUuid(from) : undefined)
  } catch (error) {
    if (error instanceof HttpError) notFound()
    throw error
  }
  const [outdated, canPublish, [skipped] = [], [missing], history] = await Promise.all([outdatedCourses(), hasRole(actor.accountId, 'quest_publisher'),
    placeSkips(place.target.placeId), missingPlaces(place.target.placeId), placeHistory(place.target.placeId)])
  const features = await placeFeatures(place.target.placeId)
  const refill = from ? history.find(version => version.id === from && !version.current) : undefined
  if (from && !refill) notFound()
  const latest = history.find(version => version.current)
  const owner = await inputOwner(actor.accountId)
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/places">장소 관리</Link></nav>
    <h1>{place.details.name}</h1>
    {saved && <p role="status">장소를 공개했습니다.</p>}
    {refill && latest && <p role="status">{`판본 ${refill.versionNo}의 값을 양식에 채웠습니다. 확인하고 공개하면 판본 ${latest.versionNo + 1}이 되고 이전 판본은 그대로 남습니다.`}</p>}
    {missing && <p role="status" className="state failed">{`${missing.title}의 새 판본 ${missing.fileName}에 이 장소의 원본 번호가 없습니다. 현장에서 확인한 뒤 고치거나 새 발급을 멈추세요. `}<Link href={'/admin/sources/' + missing.snapshotId}>판본 보기</Link></p>}
    {skipped && <p role="status" className="state failed">최근 30일에 참가자 {skipped.people}명이 건너뛰었습니다. {skipReasonsLabel(skipped.reasons)}</p>}
    <OutdatedCourses courses={outdated.filter(course => course.places.some(item => item.id === place.target.placeId))} canPublish={canPublish} />
    <div className="quest-workspace">
      <section>
        <h2>장소 수정</h2>
        {place.missions > 0 && <p>공개하면 이 장소의 미션이 코스에서 빠집니다. 공개한 뒤 이 화면에서 코스를 다시 여세요.</p>}
        {place.paused && <p>공개하면 이 장소의 미션이 다시 나옵니다.</p>}
        <PlaceForm key={place.target.baseVersionId + (from ?? '')} initial={place.details} target={place.target} publish owner={owner} next={'/admin/places/' + place.target.placeId + '?saved=1'} />
      </section>
      <section className="quest-preview">
        <h2>{place.paused ? '새 발급 중지됨' : '새 발급 가능'}</h2>
        <PlaceAvailabilityForm placeId={place.target.placeId} paused={place.paused} />
        <ClosePlaceForm target={place.target} publish next="/admin/places" />
        <h2>장소 특징</h2>
        <p>미션에 쓸 수 있는 것은 현장에서 확인한 특징뿐입니다.</p>
        {features.length ? <ul className="operator-list">{features.map(feature => <li key={feature.id}>
          <strong>{`${featureKindLabel[feature.kind]} · ${feature.value}`}</strong>
          <div>{feature.status === 'field_check'
            ? `현장 확인 ${feature.checkedAt ? when.format(new Date(feature.checkedAt)) : ''} · ${feature.checkedBy ?? '담당 기록 없음'} · ${feature.checkNote ?? ''}`
            : feature.status === 'second_source' ? '두 자료 일치 · 현장 확인 전'
              : feature.status === 'location_matched' ? '위치 일치(값은 한 자료) · 현장 확인 전' : `자료만 · ${feature.source}`}</div>
          {feature.sources.map(file => <div key={file.dataset + file.record}>{`${file.title} · ${file.record} · SHA-256 ${file.sha256.slice(0, 12)}`}</div>)}
          {feature.status !== 'field_check' && <CheckFeatureForm place={place.target.placeId} feature={feature.id} revision={feature.revision} />}
        </li>)}</ul> : <p>기록한 특징이 없습니다.</p>}
        <h3>특징 더하기</h3>
        <AddFeatureForm place={place.target.placeId} />
      </section>
    </div>
    <h2>판본 이력</h2>
    <ol className="operator-history">{history.map((version, index) => <li key={version.id}>
      <span>{`판본 ${version.versionNo}${version.current ? ' · 지금 공개 중' : ''}`}</span>
      <p>{version.changed.length ? '바뀐 항목 ' + version.changed.join(', ') : index === history.length - 1 ? '처음 공개' : '바뀐 항목 없음'}</p>
      {version.reason && <p>{`사유 ${version.reason}`}</p>}
      <time dateTime={version.publishedAt}>{when.format(new Date(version.publishedAt))}</time>
      <div>{version.reviewerId ? `담당 ${version.reviewerName ?? version.reviewerId}` : '담당 기록 없음'}</div>
      {!version.current && <p><Link href={`/admin/places/${place.target.placeId}?from=${version.id}`}>이 판본 값으로 양식 채우기</Link></p>}
    </li>)}</ol>
  </section>
}
