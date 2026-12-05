import Link from '@/shared/ui/Link'
import { notFound, redirect } from 'next/navigation'
import { ClosePlaceForm, PlaceForm, placeOperationLabel, placeStateLabel } from '@/features/manage-places'
import { editablePlace, listPlaces, ownPlaceSubmissions, readPlaceSubmission } from '@/features/manage-places/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { FilteredList } from '@/shared/ui/FilteredList'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'

export const metadata = { title: '장소 제보', robots: { index: false } }

export default async function ReportPlace({ searchParams }: { searchParams: Promise<{ place?: string; from?: string; sent?: string }> }) {
  const actor = await readActor()
  if (!actor) redirect(signInPage('/places/report'))
  const { place, from, sent } = await searchParams
  let target, details
  try {
    if (typeof from === 'string') {
      const report = await readPlaceSubmission(actor.accountId, requireUuid(from), false)
      details = report.proposal.details
      if (report.placeId) target = (await editablePlace(report.placeId, false)).target
    } else if (typeof place === 'string') ({ target, details } = await editablePlace(requireUuid(place), false))
  } catch (error) {
    if (error instanceof HttpError) notFound()
    throw error
  }
  const [reports, places] = await Promise.all([ownPlaceSubmissions(actor.accountId), listPlaces(false)])
  return <section className="sheet">
    <h1>{target ? '장소 수정 제보' : '장소 제보'}</h1>
    {sent && <><p role="status" className="state approved">제보를 접수했습니다. 운영자가 확인합니다.</p><ButtonLink href="/">첫 화면으로</ButtonLink><h2>다른 장소 제보</h2></>}
    {target && <p className="order">{details?.name}</p>}
    {target && <ClosePlaceForm target={target} publish={false} next="/places/report?sent=1" />}
    {target && <h2>정보가 다릅니다</h2>}
    <PlaceForm key={(from ?? place ?? 'new') + reports[0]?.submissionId} initial={details} target={target} publish={false} next="/places/report?sent=1" />
    {reports.length > 0 && <><h2>내 제보</h2>
      <ul className="operator-list">{reports.map(report => <li key={report.submissionId}>
        <strong>{report.name ?? '이름 없는 장소'}</strong>
        <div>{placeOperationLabel[report.operation]} · {placeStateLabel[report.state]}</div>
        {report.reason && <div>{report.reason}</div>}
        {report.state === 'revision_requested' && report.operation !== 'close' &&
          <Link href={'/places/report?from=' + report.submissionId}>고쳐서 다시 제보</Link>}
      </li>)}</ul></>}
    {places.length > 0 && <><h2>등록된 장소 고치기</h2>
      <FilteredList label="장소 찾기" rows={places.map(entry => ({ key: entry.id, text: entry.name,
        row: <Link href={'/places/report?place=' + entry.id}>{entry.name}</Link> }))} /></>}
  </section>
}
