// 정본: [방문 통계](../../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
import { notFound } from 'next/navigation'
import { VisitReport, visitRanges } from '@/features/visit-stats'
import { visitCounts } from '@/features/visit-stats/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'
import Link from '@/shared/ui/Link'

export const metadata = { title: '방문 통계' }

export default async function VisitsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const asked = (await searchParams).days
  const range = visitRanges.find(days => String(days) === asked) ?? 30
  const counts = await visitCounts(range)
  return <section className="sheet operator-sheet visit-sheet">
    <h1>방문 통계</h1>
    <p className="links">{visitRanges.map(days => days === range ? <strong key={days}>최근 {days}일</strong>
      : <Link key={days} href={'/admin/visits?days=' + days}>최근 {days}일</Link>)}</p>
    {counts ? <VisitReport counts={counts} range={range} /> : <p>이 서버에는 방문 기록을 두는 곳이 없습니다.</p>}
  </section>
}
