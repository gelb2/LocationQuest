import Link from 'next/link'
import { notFound } from 'next/navigation'
import { reviewQueue } from '@/features/review-evidence/web.server'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function ReviewQueuePage() {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const rows = await reviewQueue(actor.accountId)
  return <section className="sheet">
    <h1>사진 접수</h1>
    {rows.length ? <ul>{rows.map(row => <li key={row.id}>
      <Link href={'/admin/submissions/' + row.id}>{row.action}</Link>
    </li>)}</ul> : <p>심사할 사진이 없습니다.</p>}
  </section>
}
