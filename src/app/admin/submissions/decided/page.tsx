import Link from 'next/link'
import { notFound } from 'next/navigation'
import { decidedPhotos } from '@/entities/quest/server/photo-board'
import { decisions } from '@/features/review-evidence'
import { hasRole, readActor } from '@/shared/server/auth'
import { formatQuestTime } from '@/shared/ui/quest-time'

export const metadata = { title: '지난 판정' }

export default async function DecidedPhotosPage({ searchParams }: { searchParams: Promise<{ place?: string | string[] }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const place = String((await searchParams).place ?? '').trim()
  const photos = await decidedPhotos(place)
  return <section className="sheet operator-sheet">
    <h1>지난 판정</h1>
    <form><label className="filter">장소 이름<input type="search" name="place" defaultValue={place} maxLength={120} /></label></form>
    {photos.length ? <ul className="photo-board">{photos.map(photo => <li key={photo.id}>
      {photo.fileId ? <img src={'/api/evidence/' + photo.fileId + '/preview?size=small'} alt={photo.place + ' 접수 사진'} loading="lazy" />
        : <span className="pending-photo">사진 없음</span>}
      <p><strong>{photo.place}</strong><br />{[decisions[photo.decision] + (photo.automatic ? ' · 자동' : ''), formatQuestTime(photo.reviewedAt.toISOString()), photo.reason].join(' · ')}</p>
      <Link href={'/admin/submissions/' + photo.id}>자세히 보기</Link>
    </li>)}</ul> : <p>{place ? '이 장소의 판정이 없습니다.' : '저장한 판정이 없습니다.'}</p>}
    <p className="back"><Link href="/admin/submissions">사진 심사 목록</Link></p>
  </section>
}
