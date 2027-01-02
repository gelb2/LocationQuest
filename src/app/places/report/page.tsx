import Link from '@/shared/ui/Link'
import { notFound, redirect } from 'next/navigation'
import { ClosePlaceForm, PlaceForm, placeOperationLabel, placeStateLabel } from '@/features/manage-places'
import { editablePlace, findPlaces, ownPlaceSubmissions, readPlaceSubmission } from '@/features/manage-places/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { fullGame } from '@/shared/service'
import { Say, SayList, SayTitle } from '@/shared/ui/Say'

export const metadata = { title: '장소 제보', robots: { index: false } }

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

export default async function ReportPlace({ searchParams }: {
  searchParams: Promise<{ place?: string; from?: string; sent?: string; q?: string | string[]; after?: string | string[] }>
}) {
  const actor = await readActor()
  // While the game is paused a record comes from an AI app's connection, and 내 코스 says how (src/shared/service.ts).
  if (!actor) redirect(fullGame() ? signInPage('/places/report') : '/account')
  const asked = await searchParams, { place, from, sent } = asked
  const search = String(asked.q ?? '').trim().slice(0, 120), after = String(asked.after ?? '')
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
  const [reports, places] = await Promise.all([ownPlaceSubmissions(actor.accountId), findPlaces(search, uuid.test(after) ? after : undefined, false)])
  const more = (query: Record<string, string>) => '/places/report?' + new URLSearchParams(Object.entries(query).filter(([, value]) => value)) + '#places'
  return <section className={fullGame() ? 'sheet' : 'sheet s-report'}>
    <SayTitle text="장소 제보" />
    <h1><Say text={target ? '장소 수정 제보' : '장소 제보'} /></h1>
    {sent && <><p role="status" className="state approved"><Say text="제보를 접수했습니다. 운영자가 확인합니다." /></p><ButtonLink href="/"><Say text="첫 화면으로" /></ButtonLink><h2><Say text="다른 장소 제보" /></h2></>}
    {target && <p className="order">{details?.name}</p>}
    {target && <ClosePlaceForm target={target} publish={false} next="/places/report?sent=1" />}
    {target && <h2><Say text="정보가 다릅니다" /></h2>}
    <PlaceForm key={(from ?? place ?? 'new') + reports[0]?.submissionId} initial={details} target={target} publish={false} next="/places/report?sent=1" />
    {reports.length > 0 && <><h2><Say text="내 제보" /></h2>
      <ul className="operator-list">{reports.map(report => <li key={report.submissionId}>
        <strong>{report.name ?? <Say text="이름 없는 장소" />}</strong>
        <div><Say text={placeOperationLabel[report.operation]} /> · <Say text={placeStateLabel[report.state]} /></div>
        {report.reason && <div>{report.reason}</div>}
        {report.state === 'revision_requested' && report.operation !== 'close' &&
          <Link href={'/places/report?from=' + report.submissionId}><Say text="고쳐서 다시 제보" /></Link>}
      </li>)}</ul></>}
    {(search || places.total > 0) && <><h2 id="places"><Say text="등록된 장소 고치기" /></h2>
      <form action="/places/report#places"><label className="filter"><Say text="장소 찾기" /><input type="search" name="q" defaultValue={search} maxLength={120} /></label></form>
      <p>{search ? <Say text="‘{SEARCH}’ 장소 {N}곳" values={{ SEARCH: search, N: places.total }} /> : <Say text="전체 {N}곳" values={{ N: places.total }} />}</p>
      {places.rows.length ? <SayList label="장소 찾기 결과">{places.rows.map(entry => <li key={entry.id}>
        <Link href={'/places/report?place=' + entry.id}>{entry.name}</Link>
      </li>)}</SayList> : <p role="status"><Say text="찾는 이름이 없습니다." /></p>}
      {places.rows.length > 0 && places.rows.length < places.total && <p><Say text="{FROM}–{TO}번째" values={{ FROM: places.before + 1, TO: places.before + places.rows.length }} /></p>}
      {(places.next || after) && <p className="back">
        {after && <a href={more({ q: search })}><Say text="처음부터" /></a>}{after && places.next && ' · '}
        {places.next && <a href={more({ q: search, after: places.next })}><Say text="다음 장소" /></a>}
      </p>}</>}
  </section>
}
