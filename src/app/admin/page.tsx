import Link from '@/shared/ui/Link'
import { headers } from 'next/headers'
import { placeSkips } from '@/entities/quest/web.server'
import { OperatorCodeForm } from '@/features/operator-accounts'
import { readOwnEnrollment } from '@/features/operator-accounts/web.server'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { pendingPlaceSubmissions } from '@/features/manage-places/web.server'
import { missingPlaces } from '@/features/manage-sources/web.server'
import { reviewQueue } from '@/features/review-evidence/web.server'
import { operatorRoleLabel } from '@/shared/operator-roles'
import { readActor, readOperatorRoles } from '@/shared/server/auth'
import { serviceProvider } from '@/shared/server/provider'
import { webSignInConfig } from '@/shared/server/web-session/config'

export default async function OperatorHome({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const actor = await readActor()
  const config = webSignInConfig()
  const canSignIn = config?.operatorAcr && new URL(config.origin).host === (await headers()).get('host')
  const roles = actor?.operatorVerified ? await readOperatorRoles(actor.accountId) : []
  const [photos, reports, outdated, skipped = [], missing = []] = await Promise.all([
    actor && roles.includes('quest_reviewer') ? reviewQueue(actor.accountId) : undefined,
    roles.includes('place_admin') ? pendingPlaceSubmissions() : undefined,
    roles.includes('quest_publisher') ? outdatedCourses() : [],
    roles.includes('place_admin') ? placeSkips() : undefined,
    roles.includes('place_admin') ? missingPlaces() : undefined,
  ])
  const pending = actor && !actor.operatorVerified && (await readOperatorRoles(actor.accountId)).length > 0
    ? await readOwnEnrollment(actor.accountId) : undefined
  return <section className="sheet operator-sheet narrow">
    <h1>운영 관리</h1>
    {roles.length > 0 && <p>{roles.map(role => operatorRoleLabel[role]).join(' · ')}</p>}
    {roles.includes('super_admin') && !serviceProvider() && <p role="status">사업자 정보가 없어 위치 이용 동의를 묻지 않습니다. 일반 공개 전에 넣으세요.</p>}
    {roles.length > 0 && <ul className="operator-list operator-menu">
      {photos && <li><Link href="/admin/submissions">사진 심사</Link>{photos.length > 0 && <strong>{photos.length === 25 ? '25건 이상' : photos.length + '건'} 대기</strong>}</li>}
      {reports && <li><a href="/admin/places">장소 관리</a>{reports.length > 0 && <strong>제보 {reports.length}건 대기</strong>}</li>}
      {reports && <li><Link href="/admin/outcomes">현장 결과</Link>{skipped.length > 0 && <strong>건너뛴 장소 {skipped.length}곳</strong>}</li>}
      {reports && <li><Link href="/admin/failures">현장 오류</Link></li>}
      {(roles.includes('place_admin') || roles.includes('quest_editor')) && <li><Link href="/admin/sources">원천 자료</Link>{missing.length > 0 && <strong>{`새 판본에 없는 공개 장소 ${missing.length}곳`}</strong>}</li>}
      {(roles.includes('quest_editor') || roles.includes('quest_publisher')) && <li><Link href="/admin/quests">코스 관리</Link>{outdated.length > 0 && <strong>완주할 수 없는 코스 {outdated.length}개</strong>}</li>}
      {(roles.includes('quest_publisher') || roles.includes('super_admin')) && <li><Link href="/admin/programs">프로그램과 참가자</Link></li>}
      {roles.includes('super_admin') && <li><Link href="/admin/accounts">운영 권한 관리</Link></li>}
    </ul>}
    {!actor?.operatorVerified && canSignIn && !pending?.nickname && <form method="post" action="/api/session/start?mode=operator">
      <button type="submit">운영 로그인</button>
    </form>}
    {!actor?.operatorVerified && (await searchParams).signin === 'retry' && <p role="status">운영 로그인을 마치지 못했습니다.</p>}
    {actor?.operatorVerified && roles.length === 0 && <p>부여된 운영 권한이 없습니다.</p>}
    {pending?.nickname && <OperatorCodeForm enrolled={pending.enrolled} nickname={pending.nickname} codeReady={pending.codeReady} />}
    {!actor?.operatorVerified && !pending?.nickname && <p><Link href="/account">운영 계정으로 로그인</Link></p>}
  </section>
}
