import { notFound } from 'next/navigation'
import Link from '@/shared/ui/Link'
import { jobStatusLabel, RetryInspection, runCounts, type JobRun } from '@/features/manage-operations'
import { failedInspections, jobRuns, lastCompletedRun } from '@/features/manage-operations/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { durationLabel } from '@/shared/ui/quest-time'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const late = 2 * 3600 * 1000

function took(run: JobRun) {
  if (!run.finishedAt) return '실행 중'
  const seconds = Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000)
  return seconds < 1 ? '1초 안' : durationLabel(seconds)
}

export default async function JobsPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.includes('super_admin') && !roles.includes('quest_reviewer')) notFound()
  const reviewer = roles.includes('quest_reviewer')
  const [runs, last, failed] = await Promise.all([jobRuns(), lastCompletedRun(), failedInspections()])
  // A new database has no run yet: that is told apart from runs that have stopped finishing.
  const stale = runs.length > 0 && (!last || Date.now() - last.getTime() > late)
  return <section className="sheet operator-sheet">
    <h1>예약 작업</h1>
    <p>사진 검사와 보관 정리를 매시 한 번 실행합니다. 검사하지 못한 사진은 다음 실행에서 다시 검사하고, 네 번 실패하면 아래 목록에 남습니다.</p>
    <p role="status" className={stale ? 'state failed' : undefined}>{last ? `마지막 완료 ${kst.format(last)}` : runs.length ? '끝까지 실행한 기록이 없습니다.' : '아직 실행 기록이 없습니다. 배포 뒤 첫 매시 실행을 기다립니다.'}
      {stale && ' 2시간 넘게 끝까지 실행하지 못했습니다. 배포의 예약 작업 설정과 로그를 확인하세요.'}</p>
    <h2>재시도 한도를 넘긴 사진 검사</h2>
    {failed.length ? <ul className="operator-list">{failed.map(photo => <li key={photo.id}>
      <strong>{photo.place}</strong> <span>{photo.mission}</span>
      <div><time dateTime={new Date(photo.acceptedAt).toISOString()}>{kst.format(new Date(photo.acceptedAt)) + ' 접수'}</time>
        {reviewer && <> · <Link href={'/admin/submissions/' + photo.id}>자세히 보기</Link></>}</div>
      {reviewer && <RetryInspection id={photo.id} />}
    </li>)}</ul> : <p>재시도 한도를 넘긴 사진이 없습니다.</p>}
    {!reviewer && failed.length > 0 && <p>사진 심사자가 사진마다 다시 검사 단추로 대기열에 다시 넣습니다.</p>}
    <h2>최근 실행 50번</h2>
    {runs.length ? <div className="scroll" tabIndex={0} role="region" aria-label="최근 예약 작업 실행"><table className="outcomes">
      <thead><tr><th scope="col">시작</th><th scope="col">결과</th><th scope="col">걸린 시간</th><th scope="col">사진 검사</th><th scope="col">보관 정리</th><th scope="col">배포</th></tr></thead>
      <tbody>{runs.map(run => { const counts = runCounts(run.counts); return <tr key={run.id} className={run.status === 'failed' || run.status === 'partial' ? 'off' : undefined}>
        <th scope="row">{kst.format(new Date(run.startedAt))}</th>
        <td>{jobStatusLabel(run)}</td>
        <td>{took(run)}</td>
        <td>{counts.inspected}</td><td>{counts.removed}</td><td>{run.deployment ?? '로컬'}</td>
      </tr> })}</tbody>
    </table></div> : <p>아직 실행 기록이 없습니다.</p>}
  </section>
}
