import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ClosePlaceForm, PlaceAvailabilityForm, PlaceForm } from '@/features/manage-places'
import { editablePlace } from '@/features/manage-places/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function EditPlace({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  let place
  try {
    place = await editablePlace(requireUuid((await params).id), true)
  } catch (error) {
    if (error instanceof HttpError) notFound()
    throw error
  }
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/places">장소 관리</Link></nav>
    <h1>{place.details.name}</h1>
    <div className="quest-workspace">
      <section>
        <h2>장소 수정</h2>
        {place.missions > 0 && <p>수정해 공개하면 현재 장소 정보로 만든 미션 {place.missions}개가 새 제안에서 빠집니다. 공개한 뒤 <Link href="/admin/quests">퀘스트 관리</Link>에서 다시 게시하세요.</p>}
        {place.paused && <p>수정해 공개하면 새 발급도 다시 시작됩니다.</p>}
        <PlaceForm key={place.target.baseVersionId} initial={place.details} target={place.target} publish next="/admin/places" />
      </section>
      <section className="quest-preview">
        <h2>{place.paused ? '새 발급 중지됨' : '새 발급 가능'}</h2>
        <PlaceAvailabilityForm placeId={place.target.placeId} paused={place.paused} />
        <ClosePlaceForm target={place.target} publish next="/admin/places" />
      </section>
    </div>
  </section>
}
