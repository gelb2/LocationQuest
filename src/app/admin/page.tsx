import Link from '@/shared/ui/Link'
import { headers } from 'next/headers'
import { placeSkips } from '@/entities/quest/web.server'
import { OperatorCodeForm } from '@/features/operator-accounts'
import { readOwnEnrollment } from '@/features/operator-accounts/web.server'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { switchState } from '@/features/manage-operations'
import { lastCompletedRun, readOperationsSettings } from '@/features/manage-operations/web.server'
import { missingPlaces } from '@/features/manage-sources/web.server'
import { operatorFigures, operatorTasks } from '@/features/operator-tasks/web.server'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { readActor, readOperatorRoles } from '@/shared/server/auth'
import { serviceProvider } from '@/shared/server/provider'
import { webSignInConfig } from '@/shared/server/web-session/config'

export default async function OperatorHome({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const actor = await readActor()
  const config = webSignInConfig()
  const canSignIn = config?.operatorAcr && new URL(config.origin).host === (await headers()).get('host')
  const roles = actor?.operatorVerified ? await readOperatorRoles(actor.accountId) : []
  const place = roles.includes('place_admin')
  const [outdated, skipped, missing, figures] = await Promise.all([
    roles.includes('quest_publisher') ? outdatedCourses() : [],
    place ? placeSkips() : [],
    place ? missingPlaces() : [],
    roles.length ? operatorFigures() : [],
  ])
  const watcher = roles.includes('super_admin') || roles.includes('quest_reviewer')
  const [lastRun, switches] = await Promise.all([watcher ? lastCompletedRun() : undefined,
    roles.includes('super_admin') ? readOperationsSettings().then(switchState) : []])
  const stale = watcher && (!lastRun || Date.now() - lastRun.getTime() > 2 * 3_600_000)
  const tasks = await operatorTasks(roles, { skipped: skipped.length, missing: missing.length, outdated: outdated.length })
  const pending = actor && !actor.operatorVerified && (await readOperatorRoles(actor.accountId)).length > 0
    ? await readOwnEnrollment(actor.accountId) : undefined
  return <section className="sheet operator-sheet narrow">
    <h1>운영 관리</h1>
    {roles.length > 0 && <p>{roles.map(role => operatorRoleLabel[role]).join(' · ')}</p>}
    {roles.includes('super_admin') && !serviceProvider() && <p role="status">처리방침과 위치 약관이 닫혀 있어 참가자에게 위치 이용 동의를 묻지 않습니다. 일반 공개 전에 법률 검토를 마치고 <Link href="/admin/system">운영 점검</Link>의 사업자 정보와 약관 공개를 채우세요.</p>}
    {switches.length > 0 && <p role="status" className="state failed">{'지금 ' + switches.join(' · ') + ' · '}<Link href="/admin/settings">운영 스위치</Link></p>}
    {stale && <p role="status" className="state failed">매시 사진 검사가 2시간 넘게 끝까지 실행되지 않았습니다. <Link href="/admin/jobs">예약 작업</Link></p>}
    {tasks.length > 0 && <>
      <h2>오늘 할 일</h2>
      <ul className="operator-list operator-menu">{tasks.map(task => <li key={task.label}>
        <div>{task.href.startsWith('/admin/places') ? <a href={task.href}>{task.label}</a> : <Link href={task.href}>{task.label}</Link>}
          {task.detail && <div>{task.detail}</div>}</div>
        {task.count > 0 ? <strong>{task.count + task.unit}</strong> : <span>{'0' + task.unit}</span>}
      </li>)}</ul>
    </>}
    {figures.length > 0 && <>
      <h2>운영 현황</h2>
      <table className="outcomes">
        <thead><tr><th scope="col">한국 시간 자정부터</th><th scope="col">오늘</th><th scope="col">7일</th></tr></thead>
        <tbody>{figures.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.today}</td><td>{row.week}</td></tr>)}</tbody>
      </table>
    </>}
    {roles.length > 0 && <>
      <h2>메뉴</h2>
      <ul className="operator-list operator-menu">
        {roles.includes('quest_reviewer') && <li><Link href="/admin/submissions">사진 심사</Link></li>}
        {place && <li><a href="/admin/places">장소 관리</a></li>}
        {place && <li><a href="/admin/places/checks">현장 확인</a></li>}
        {place && <li><Link href="/admin/outcomes">현장 결과</Link></li>}
        {place && <li><Link href="/admin/failures">현장 오류</Link></li>}
        {(place || roles.includes('quest_editor')) && <li><Link href="/admin/sources">원천 자료</Link></li>}
        {(roles.includes('quest_editor') || roles.includes('quest_publisher')) && <li><Link href="/admin/quests">코스 관리</Link></li>}
        {(roles.includes('quest_publisher') || roles.includes('super_admin')) && <li><Link href="/admin/programs">프로그램과 참가자</Link></li>}
        {roles.includes('super_admin') && <li><Link href="/admin/accounts">운영 권한 관리</Link></li>}
        {roles.includes('super_admin') && <li><Link href="/admin/settings">운영 스위치</Link></li>}
        {roles.includes('super_admin') && <li><Link href="/admin/audit">변경·접속 기록</Link></li>}
        {watcher && <li><Link href="/admin/jobs">예약 작업</Link></li>}
        {(roles.includes('quest_publisher') || roles.includes('super_admin')) && <li><Link href="/admin/reports">운영 보고서</Link></li>}
      </ul>
    </>}
    {!actor?.operatorVerified && canSignIn && !pending?.nickname && <form method="post" action="/api/session/start?mode=operator">
      <button type="submit">운영 로그인</button>
    </form>}
    {!actor?.operatorVerified && (await searchParams).signin === 'retry' && <p role="status">운영 로그인을 마치지 못했습니다.</p>}
    {actor?.operatorVerified && roles.length === 0 && <p>부여된 운영 권한이 없습니다.</p>}
    {pending?.nickname && <OperatorCodeForm enrolled={pending.enrolled} nickname={pending.nickname} codeReady={pending.codeReady} />}
    {!actor?.operatorVerified && !pending?.nickname && <p><Link href="/account">운영 계정으로 로그인</Link></p>}
  </section>
}
