// 정본: [아르고스 문구](../../../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import { notFound } from 'next/navigation'
import { ArgosCopyHome, CopyTabs } from '@/features/manage-argos-copy'
import { listCopy } from '@/features/manage-argos-copy/web.server'
import { inputOwner } from '@/features/operator-accounts/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

export default async function ArgosCopyPage({ searchParams }: { searchParams: Promise<{ situation?: string | string[]; find?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const [data, owner, { situation, find }] = await Promise.all([listCopy('ticker'), inputOwner(actor.accountId), searchParams])
  return <section className="sheet operator-sheet argos-sheet">
    <h1>아르고스 문구</h1>
    <CopyTabs now="ticker" />
    <p>게임 모드 위쪽 티커에 나오는 뉴스와 무전입니다.</p>
    <ArgosCopyHome key={JSON.stringify([situation, find])} data={data} owner={owner} situation={String(situation ?? '')} find={String(find ?? '')} />
  </section>
}
