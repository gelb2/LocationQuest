import { notFound } from 'next/navigation'
import { programLabel } from '@/entities/program/contract'
import { listPrograms } from '@/entities/program/web.server'
import { ReportDownload, reportColumns, type ReportRow } from '@/features/manage-operations'
import { programReport, reportPeriod } from '@/features/manage-operations/web.server'
import { HttpError } from '@/shared/http/response'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { failureKinds, type FailureKind } from '@/shared/failures'
import { durationLabel } from '@/shared/ui/quest-time'

function Missions({ label, rows, extra }: { label: string; rows: (Omit<ReportRow, 'name'> & { name: string; started?: number; completed?: number; places?: number })[]; extra?: boolean }) {
  return <div className="scroll" tabIndex={0} role="region" aria-label={label}><table className="outcomes">
    <thead><tr><th scope="col">{label}</th>{extra && <><th scope="col">장소</th><th scope="col">코스 시작</th><th scope="col">완주</th></>}
      {reportColumns.map(([key, name]) => <th key={key} scope="col">{name}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.name}><th scope="row">{row.name}</th>
      {extra && <><td>{row.places}</td><td>{row.started}</td><td>{row.completed}</td></>}
      {reportColumns.map(([key]) => <td key={key}>{row[key]}</td>)}</tr>)}</tbody>
  </table></div>
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ program?: string; from?: string; to?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.includes('quest_publisher') && !roles.includes('super_admin')) notFound()
  const programs = await listPrograms(), asked = await searchParams
  const program = asked.program ?? programs[0]?.id
  const period = program ? (() => { try { return reportPeriod({ ...asked, program }) } catch (error) { if (error instanceof HttpError) return null; throw error } })() : null
  const report = period ? await programReport(period).catch(error => { if (error instanceof HttpError) return null; throw error }) : null
  const csv = period && `/api/admin/reports/program?${new URLSearchParams({ programId: period.programId, from: period.from, to: period.to, format: 'csv' })}`
  return <section className="sheet operator-sheet">
    <h1>운영 보고서</h1>
    {programs.length ? <form className="review-form operator-form report-filter" method="get" action="/admin/reports">
      <label>프로그램<select name="program" defaultValue={program}>{programs.map(option =>
        <option key={option.id} value={option.id}>{programLabel(option)}</option>)}</select></label>
      <label>첫날<input name="from" type="date" required defaultValue={period?.from} /></label>
      <label>마지막 날<input name="to" type="date" required defaultValue={period?.to} /></label>
      <button type="submit">보고서 보기</button>
    </form> : <p>등록한 프로그램이 없습니다.</p>}
    {program && !period && <p role="status">기간을 확인하세요. 첫날이 마지막 날보다 늦지 않고 366일 안이어야 합니다.</p>}
    {report && <>
      <h2>{`${report.program.name} · ${report.from} ~ ${report.to} (한국 시간)`}</h2>
      <ReportDownload href={csv!} />
      <ul className="operator-list">
        <li>{`등록한 참가자 ${report.registered}명 · 기간에 미션을 받은 참가자 ${report.active}명`}</li>
        <li>{`사진 접수 ${report.photos.submitted}장 · 자동 승인 ${report.photos.automatic} · 운영자 승인 ${report.photos.approved} · 재촬영 요청 ${report.photos.resubmit} · 실패 판정 ${report.photos.failed}`}</li>
        <li>{`지금 심사 대기 ${report.photos.waiting}장 · 운영자 첫 판정까지 중앙값 ${report.photos.waitSeconds === null ? '없음' : durationLabel(report.photos.waitSeconds)}`}</li>
      </ul>
      <h3>미션</h3>
      <Missions label="프로그램 전체" rows={[{ name: '전체', ...report.totals }]} />
      <h3>코스</h3>
      {report.courses.length ? <Missions label="코스" rows={report.courses} extra /> : <p>기간에 받은 미션이 없습니다.</p>}
      <h3>장소</h3>
      {report.places.length ? <Missions label="장소" rows={report.places} /> : <p>기간에 받은 미션이 없습니다.</p>}
      <h3>화면 오류</h3>
      <p>계정과 연결하지 않고 모은 전체 참가자의 수입니다. 30일 동안 보관합니다.</p>
      {report.failures.length ? <ul className="operator-list">{report.failures.map(failure => <li key={failure.kind}>
        {`${failureKinds[failure.kind as FailureKind] ?? failure.kind} ${failure.times}번`}</li>)}</ul> : <p>기록된 오류가 없습니다.</p>}
    </>}
  </section>
}
