import Link from 'next/link'
import { notFound } from 'next/navigation'
import { reviewQueue } from '@/features/review-evidence/web.server'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function ReviewQueuePage() {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const rows = await reviewQueue(actor.accountId)
  return <section className="sheet">
    <nav aria-label="운영 경로"><Link href="/admin">운영 관리</Link></nav>
    <h1>사진 심사</h1>
    {rows.length ? <ul className="operator-list">{rows.map(row => <li key={row.id}>
      <Link className="review-row" href={'/admin/submissions/' + row.id}>
        {row.fileId ? <img src={'/api/evidence/' + row.fileId + '/preview'} alt="" width={96} height={72} loading="lazy" /> : <span className="pending-photo">검사 중</span>}
        <span><strong>{row.place}</strong><br />
          {row.distance === null ? '촬영 위치 없음' : `촬영 지점에서 ${Math.round(row.distance)}m`}<br />
          {formatQuestTime(row.acceptedAt.toISOString())}</span>
      </Link>
    </li>)}</ul> : <p>심사할 사진이 없습니다.</p>}
  </section>
}
