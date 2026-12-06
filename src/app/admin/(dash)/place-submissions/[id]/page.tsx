import { notFound } from 'next/navigation'
import { PlaceSummary, ReviewPlaceForm, placeOperationLabel, placeStateLabel } from '@/features/manage-places'
import { editablePlace, readPlaceSubmission } from '@/features/manage-places/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, readOperator } from '@/shared/server/auth'

export default async function ReviewPlace({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  let report, current
  try {
    report = await readPlaceSubmission(actor.accountId, requireUuid((await params).id), true)
    if (report.placeId && report.state === 'submitted') current = await editablePlace(report.placeId, true)
  } catch (error) {
    if (!(error instanceof HttpError) || !report) notFound()
  }
  const { operation, details } = report.proposal
  return <section className="sheet operator-sheet">
    {/* The place screens get the camera and location as a whole page: a link there opens a new document. */}
    <nav aria-label="운영 경로"><a href="/admin/places">장소 관리</a></nav>
    <h1>{placeOperationLabel[operation]} 제보</h1>
    <div className="quest-workspace">
      <section>
        {details && <><h2>제보 내용</h2><PlaceSummary details={details} /></>}
        {current && <><h2>현재 공개 정보</h2><PlaceSummary details={current.details} /></>}
      </section>
      <section className="quest-preview">
        <h2>{placeStateLabel[report.state]}</h2>
        {report.reason && <p>{report.reason}</p>}
        {report.state === 'submitted' && <ReviewPlaceForm submissionId={report.submissionId} />}
      </section>
    </div>
  </section>
}
