import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { pendingPhotos } from '@/entities/quest/server/photo-board'
import { PhotoBoard } from '@/features/review-evidence'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { hasRole, readOperator } from '@/shared/server/auth'

const holds = { blank: '한 가지 색뿐인 사진', reused: '전에 낸 파일', too_fast: '이동 시간이 너무 짧음', exact_point: '촬영 지점과 똑같은 좌표' }
const checks = { queued: '파일 검사 중', ready: '', bad_file: '읽을 수 없는 파일', inspection_failed: '파일 검사 실패' }

export default async function ReviewQueuePage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const photos = await pendingPhotos()
  return <section className="sheet operator-sheet">
    <h1>사진 심사</h1>
    {photos.length ? <PhotoBoard photos={photos.map(photo => ({ id: photo.id, version: photo.version, place: photo.place, action: photo.action,
      fileId: photo.inspection === 'ready' ? photo.fileId : null, inspection: photo.inspection,
      note: [photo.hold && holds[photo.hold], checks[photo.inspection], photo.distance === null ? '촬영 위치 없음' : `촬영 지점에서 ${Math.round(photo.distance)}m`,
        formatQuestTime(photo.acceptedAt.toISOString())].filter(Boolean).join(' · ') }))} /> : <p>심사할 사진이 없습니다.</p>}
    <p className="back"><Link href="/admin/submissions/decided">지난 판정</Link></p>
  </section>
}
