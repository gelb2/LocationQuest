import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { pendingPhotos } from '@/entities/quest/server/photo-board'
import { PhotoBoard, photoOrigin, withoutLocationLabel } from '@/features/review-evidence'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { hasRole, readOperator } from '@/shared/server/auth'

const holds = { blank: '한 가지 색뿐인 사진', reused: '전에 낸 파일', too_fast: '이동 시간이 너무 짧음', exact_point: '촬영 지점과 똑같은 좌표' }
const checks = { queued: '파일 검사 중', ready: '', bad_file: '읽을 수 없는 파일', inspection_failed: '파일 검사 실패' }

// ?from=ai keeps the photos sent from an AI app or the web chat and those whose mission was received without a location.
// [AI 앱 수락·제출](../../../../../USER-LLM-CANON.md#ai-앱-수락제출)
export default async function ReviewQueuePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const ai = (await searchParams).from === 'ai'
  const photos = await pendingPhotos(ai)
  return <section className="sheet operator-sheet">
    <h1>사진 심사</h1>
    <p className="links">{ai ? <><Link href="/admin/submissions">모든 사진</Link><strong>AI 앱 제출·위치 미확인 수락</strong></>
      : <><strong>모든 사진</strong><Link href="/admin/submissions?from=ai">AI 앱 제출·위치 미확인 수락</Link></>}</p>
    {photos.length ? <PhotoBoard ai={ai} photos={photos.map(photo => ({ id: photo.id, version: photo.version, place: photo.place, action: photo.action,
      fileId: photo.inspection === 'ready' ? photo.fileId : null, inspection: photo.inspection,
      note: [photoOrigin(photo.via, photo.app), photo.withoutLocation && withoutLocationLabel, photo.hold && holds[photo.hold], checks[photo.inspection], photo.distance === null ? '촬영 위치 없음' : `촬영 지점에서 ${Math.round(photo.distance)}m`,
        formatQuestTime(photo.acceptedAt.toISOString())].filter(Boolean).join(' · ') }))} /> : <p>{ai ? 'AI 앱으로 내거나 위치 없이 수락한 미션의 심사할 사진이 없습니다.' : '심사할 사진이 없습니다.'}</p>}
    <p className="back"><Link href={'/admin/submissions/decided' + (ai ? '?from=ai' : '')}>지난 판정</Link></p>
  </section>
}
