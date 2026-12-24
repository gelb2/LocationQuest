// 정본: [아르고스 문구](../../../../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import { notFound } from 'next/navigation'
import { ArgosTalkHome, CopyTabs } from '@/features/manage-argos-copy'
import { listCopy } from '@/features/manage-argos-copy/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

export default async function ArgosTalkPage({ searchParams }: { searchParams: Promise<{ slot?: string | string[]; find?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const [data, { slot, find }] = await Promise.all([listCopy('talk'), searchParams])
  return <section className="sheet operator-sheet argos-sheet">
    <h1>아르고스 문구</h1>
    <CopyTabs now="talk" />
    <p>전차 위 말풍선, 왼쪽 로그, 브리치와 결산 판에 나오는 글입니다.</p>
    <ArgosTalkHome key={`${slot} ${find}`} data={data} slot={String(slot ?? '')} find={String(find ?? '')} />
  </section>
}
