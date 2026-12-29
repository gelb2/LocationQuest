import { notFound } from 'next/navigation'
import Link from '@/shared/ui/Link'
import { RetryInspection } from '@/features/manage-operations'
import { DecisionHistory, photoOrigin, ReviewForm, withoutLocationLabel } from '@/features/review-evidence'
import { reviewQueue, reviewState } from '@/features/review-evidence/web.server'
import { requireUuid } from '@/shared/http/response'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { readOperator } from '@/shared/server/auth'

const exifLabels = {
  present: '원본 EXIF 있음',
  absent: '원본 EXIF 없음',
  unreadable: '원본 EXIF를 읽을 수 없습니다.',
  not_applicable: '원본 EXIF 검사 대상 아님',
}

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; history?: string; place?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const id = await params.then(row => row.id).then(requireUuid).catch(() => notFound())
  const item = await reviewState(actor.accountId, id)
  if (!item) notFound()
  const asked = await searchParams
  const ai = asked.from === 'ai', fromHistory = asked.history === '1'
  const queueQuery = ai ? '?from=ai' : ''
  const place = String(asked.place ?? '').trim().slice(0, 120)
  const historyQuery = new URLSearchParams(queueQuery)
  if (place) historyQuery.set('place', place)
  const historySearch = historyQuery.toString()
  const returnTo = fromHistory
    ? '/admin/submissions/decided' + (historySearch ? '?' + historySearch : '')
    : '/admin/submissions' + queueQuery
  const next = (await reviewQueue(actor.accountId, ai)).find(row => row.id !== id)
  const nextPhoto = next && ('/admin/submissions/' + next.id + queueQuery)
  return <section className="sheet operator-sheet review">
    {item.inspection === 'ready' && <img className="review-image" src={'/api/evidence/' + item.fileId + '/preview'} alt="접수 사진" />}
    <div>
    <h1>사진 심사</h1>
    <p className="order">{item.instructions}</p>
    {(item.via !== 'game' || item.withoutLocation) && <p className="state in_review">{[photoOrigin(item.via, item.app), item.withoutLocation && withoutLocationLabel]
      .filter(Boolean).join(' · ')}. 자동 승인하지 않고 운영자가 판정합니다.</p>}
    <p>{item.distance === null ? '촬영 위치 없음'
      : `촬영 지점에서 ${Math.round(item.distance)}m · 위치 오차 ${Math.round(item.accuracy ?? 0)}m`}</p>
    {item.exifStatus && <p>{exifLabels[item.exifStatus]}</p>}
    {item.hasEarlierIdenticalPhoto && <p>이 프로그램의 이전 제출에 같은 사진 파일이 있습니다.</p>}
    {item.state === 'in_review' && item.inspection === 'queued' && <p>파일 검사 중</p>}
    {item.state === 'in_review' && item.inspection === 'bad_file' && <p>사진 파일을 읽을 수 없습니다.</p>}
    {item.state === 'in_review' && item.inspection === 'inspection_failed' && <><p>재시도 한도까지 사진 검사를 완료하지 못했습니다.</p><RetryInspection id={id} /></>}
    {item.state === 'in_review' && item.inspection !== 'queued' &&
      <ReviewForm id={id} version={item.version} valid={item.inspection === 'ready'}
        next={nextPhoto ?? returnTo} owner={actor.accountId} />}
    {item.state !== 'in_review' && <><p className="state approved">판정이 저장됐습니다.</p>
      {nextPhoto ? <ButtonLink href={nextPhoto}>다음 사진 심사</ButtonLink> : <p>심사할 사진이 더 없습니다.</p>}</>}
    {item.history.length > 0 && <DecisionHistory id={id} item={item} owner={actor.accountId} />}
    <p className="back"><Link href={returnTo}>{fromHistory ? '지난 판정 목록' : '사진 심사 목록'}</Link></p>
    </div>
  </section>
}
