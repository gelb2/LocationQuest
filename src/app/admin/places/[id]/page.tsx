import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { ClosePlaceForm, PlaceAvailabilityForm, PlaceForm } from '@/features/manage-places'
import { editablePlace } from '@/features/manage-places/web.server'
import { OutdatedCourses } from '@/features/manage-quests'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { missingPlaces } from '@/features/manage-sources/web.server'
import { skipReasonsLabel } from '@/entities/quest/contract'
import { placeSkips } from '@/entities/quest/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function EditPlace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  let place
  try {
    place = await editablePlace(requireUuid((await params).id), true)
  } catch (error) {
    if (error instanceof HttpError) notFound()
    throw error
  }
  const [outdated, canPublish, [skipped] = [], [missing]] = await Promise.all([outdatedCourses(), hasRole(actor.accountId, 'quest_publisher'),
    placeSkips(place.target.placeId), missingPlaces(place.target.placeId)])
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/places">장소 관리</Link></nav>
    <h1>{place.details.name}</h1>
    {(await searchParams).saved && <p role="status">장소를 공개했습니다.</p>}
    {missing && <p role="status" className="state failed">{`${missing.title}의 새 판본 ${missing.fileName}에 이 장소의 원본 번호가 없습니다. 현장에서 확인한 뒤 고치거나 새 발급을 멈추세요. `}<Link href={'/admin/sources/' + missing.snapshotId}>판본 보기</Link></p>}
    {skipped && <p role="status" className="state failed">최근 30일에 참가자 {skipped.people}명이 건너뛰었습니다. {skipReasonsLabel(skipped.reasons)}</p>}
    <OutdatedCourses courses={outdated.filter(course => course.places.some(item => item.id === place.target.placeId))} canPublish={canPublish} />
    <div className="quest-workspace">
      <section>
        <h2>장소 수정</h2>
        {place.missions > 0 && <p>공개하면 이 장소의 미션이 코스에서 빠집니다. 공개한 뒤 이 화면에서 코스를 다시 여세요.</p>}
        {place.paused && <p>공개하면 이 장소의 미션이 다시 나옵니다.</p>}
        <PlaceForm key={place.target.baseVersionId} initial={place.details} target={place.target} publish next={'/admin/places/' + place.target.placeId + '?saved=1'} />
      </section>
      <section className="quest-preview">
        <h2>{place.paused ? '새 발급 중지됨' : '새 발급 가능'}</h2>
        <PlaceAvailabilityForm placeId={place.target.placeId} paused={place.paused} />
        <ClosePlaceForm target={place.target} publish next="/admin/places" />
      </section>
    </div>
  </section>
}
