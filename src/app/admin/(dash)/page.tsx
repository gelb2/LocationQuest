import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import Link from '@/shared/ui/Link'
import { placeSkips } from '@/entities/quest/web.server'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { switchState } from '@/features/manage-operations'
import { jobRuns, readOperationsSettings } from '@/features/manage-operations/web.server'
import { missingPlaces } from '@/features/manage-sources/web.server'
import { memberFigures } from '@/features/manage-members/web.server'
import { visitsToday } from '@/features/visit-stats/web.server'
import { operatorFigures, operatorTasks } from '@/features/operator-tasks/web.server'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { serviceProvider } from '@/shared/server/provider'

export const metadata = { title: '대시보드' }

/**
 * Candidate's dashboard: the work waiting for each role first, then today's and the last seven days' numbers. After the first sign-in
 * that set the account's password (`?password=set`) one line says so.
 */
export default async function OperatorHome({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) redirect('/admin/login')
  const roles = await readOperatorRoles(actor.accountId)
  const place = roles.includes('place_admin')
  const [outdated, skipped, missing, figures, members] = await Promise.all([
    roles.includes('quest_publisher') ? outdatedCourses() : [],
    place ? placeSkips() : [],
    place ? missingPlaces() : [],
    roles.length ? operatorFigures() : [],
    roles.length ? memberFigures() : undefined,
  ])
  const watcher = roles.includes('super_admin') || roles.includes('quest_reviewer')
  const [switches, runs, visits] = await Promise.all([roles.includes('super_admin') ? readOperationsSettings().then(switchState) : [], watcher ? jobRuns() : undefined,
    roles.includes('super_admin') ? visitsToday() : undefined])
  // There is no schedule since 2026-12-12: the cleanup runs after photos and acceptances, so only a failed last run is a sign.
  const stale = watcher && runs?.[0]?.status === 'failed'
  const tasks = await operatorTasks(roles, { skipped: skipped.length, missing: missing.length, outdated: outdated.length })
  const action = tasks[0] ?? (roles.includes('super_admin') ? { label: '계정·권한', href: '/admin/accounts' } : undefined)
  const waiting = tasks.reduce((sum, task) => sum + task.count, 0)
  const open = (href: string, body: ReactNode, className?: string) => href.startsWith('/admin/places')
    ? <a href={href} className={className}>{body}</a> : <Link href={href} className={className}>{body}</Link>
  return <div className="admin-dashboard">
    <header className="admin-page-header">
      <div>
        <p className="admin-page-eyebrow">업무 현황</p>
        <h1>대시보드</h1>
        <p className="admin-page-lead">{roles.length ? roles.map(role => operatorRoleLabel[role]).join(' · ') + ' 역할에서 기다리는 일과 오늘 숫자입니다.'
          : '부여된 운영 권한이 없습니다. 최고관리자에게 역할을 받으세요.'}</p>
      </div>
      {action && open(action.href, <>{action.label + ' 열기'}<ArrowIcon /></>, 'admin-primary-action')}
    </header>
    {(await searchParams).password === 'set' && <p role="status" className="admin-notice">비밀번호를 정했습니다.</p>}
    {roles.includes('super_admin') && !serviceProvider() && <p role="status" className="admin-notice">처리방침과 위치 약관이 닫혀 있어 참가자에게 위치 이용 동의를 묻지 않습니다. 일반 공개 전에 법률 검토를 마치고 <Link href="/admin/system">운영 점검</Link>의 사업자 정보와 약관 공개를 채우세요.</p>}
    {switches.length > 0 && <p role="status" className="admin-alert">{'지금 ' + switches.join(' · ') + ' · '}<Link href="/admin/settings">설정</Link></p>}
    {stale && <p role="status" className="admin-alert">마지막 보관 정리가 실패했습니다. <Link href="/admin/jobs">예약 작업</Link></p>}
    {(tasks.length > 0 || figures.length > 0) && <div className="admin-dashboard-columns">
      {tasks.length > 0 && <section className="admin-panel" aria-labelledby="tasks-title">
        <div className="admin-panel-heading">
          <div><p className="admin-page-eyebrow">바로가기</p><h2 id="tasks-title">오늘 할 일</h2></div>
          {waiting > 0 && <span className="admin-count-badge">{`기다리는 일 ${waiting}`}</span>}
        </div>
        <ul className="admin-task-list">{tasks.map((task, index) => <li key={task.label} className="admin-task-item">
          <span className="admin-task-number" aria-hidden="true">{index + 1}</span>
          <span className="admin-task-body">{open(task.href, task.label)}{task.detail && <small>{task.detail}</small>}</span>
          {task.count > 0 ? <strong>{task.count + task.unit}</strong> : <span>{'0' + task.unit}</span>}
        </li>)}</ul>
      </section>}
      {figures.length > 0 && <section className="admin-panel" aria-labelledby="figures-title">
        <div className="admin-panel-heading"><div><p className="admin-page-eyebrow">오늘과 최근 7일</p><h2 id="figures-title">운영 현황</h2></div></div>
        <table className="outcomes">
          <thead><tr><th scope="col">한국 시간 자정부터</th><th scope="col">오늘</th><th scope="col">7일</th></tr></thead>
          <tbody>{figures.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.today}</td><td>{row.week}</td></tr>)}
            {members && <tr><th scope="row">새 회원</th><td>{members.today}</td><td>{members.week}</td></tr>}</tbody>
        </table>
        {visits && <p>{`오늘 방문 ${visits.opens.toLocaleString('ko-KR')}번 · 모드에 들어간 브라우저 ${visits.players.toLocaleString('ko-KR')}개 · `}<Link href="/admin/visits">방문 통계</Link></p>}
        {members && <p>{`전체 회원 ${members.total.toLocaleString('ko-KR')}명 · 닉네임 가입 ${members.named.toLocaleString('ko-KR')}명`}</p>}
      </section>}
    </div>}
  </div>
}

function ArrowIcon() {
  return <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
    <path d="M3 7.5h8.5M8.5 4.5l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}
