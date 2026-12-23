// 정본: [아르고스 문구](../../../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import { notFound } from 'next/navigation'
import { ArgosCopyHome } from '@/features/manage-argos-copy'
import { listCopy } from '@/features/manage-argos-copy/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

export default async function ArgosCopyPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const data = await listCopy()
  return <section className="sheet operator-sheet argos-sheet">
    <h1>아르고스 문구</h1>
    <p>게임 모드 위쪽 티커에 나오는 뉴스와 무전입니다.</p>
    <ArgosCopyHome data={data} />
  </section>
}
