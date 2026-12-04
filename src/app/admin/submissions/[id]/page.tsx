import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ReviewForm } from '@/features/review-evidence'
import { reviewState } from '@/features/review-evidence/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

const exifLabels = {
  present: '원본 EXIF 있음',
  absent: '원본 EXIF 없음',
  unreadable: '원본 EXIF를 읽을 수 없습니다.',
  not_applicable: '원본 EXIF 검사 대상 아님',
}

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const id = await params.then(row => row.id).then(requireUuid).catch(() => notFound())
  const item = await reviewState(actor.accountId, id)
  if (!item) notFound()
  return <section className="sheet">
    <Link href="/admin/submissions">사진 접수 목록</Link>
    <h1>사진 심사</h1>
    <p>{item.instructions}</p>
    {item.inspection === 'ready' && <img className="review-image" src={'/api/evidence/' + item.fileId + '/preview'} alt="접수 사진" />}
    <p>{item.distance === null ? '촬영 위치 없음'
      : `촬영 지점에서 ${Math.round(item.distance)}m · 위치 오차 ${Math.round(item.accuracy ?? 0)}m`}</p>
    {item.exifStatus && <p>{exifLabels[item.exifStatus]}</p>}
    {item.hasEarlierIdenticalPhoto && <p>이 프로그램의 이전 제출에 같은 사진 파일이 있습니다.</p>}
    {item.state === 'in_review' && item.inspection === 'queued' && <p>파일 검사 중</p>}
    {item.state === 'in_review' && item.inspection === 'bad_file' && <p>사진 파일을 읽을 수 없습니다.</p>}
    {item.state === 'in_review' && item.inspection === 'inspection_failed' && <p>재시도 한도까지 사진 검사를 완료하지 못했습니다.</p>}
    {item.state === 'in_review' && item.inspection !== 'queued' &&
      <ReviewForm id={id} version={item.version} valid={item.inspection === 'ready'} />}
    {item.state !== 'in_review' && <p>판정이 저장됐습니다.</p>}
  </section>
}
