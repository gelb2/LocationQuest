import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { placeOperationLabel } from '@/features/manage-places'
import { placeReportQueue } from '@/features/manage-places/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

export const metadata = { title: '제보 심사' }

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

/** Participants' place reports and change proposals waiting for review, first come first. Each opens its review screen. */
export default async function PlaceReports() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const queue = await placeReportQueue()
  return <section className="sheet operator-sheet">
    <h1>제보 심사</h1>
    <p>{queue.total ? `검수할 장소 제보 ${queue.total}건` : '검수할 장소 제보가 없습니다.'}{queue.total > queue.rows.length && ` · 먼저 들어온 ${queue.rows.length}건을 보여 줍니다.`}</p>
    {queue.rows.length > 0 && <ul className="operator-list">{queue.rows.map(row => <li key={row.submissionId}>
      <Link href={'/admin/place-submissions/' + row.submissionId}>{row.name ?? '이름 없는 장소'}</Link>
      <div>{`${placeOperationLabel[row.operation]} · ${kst.format(new Date(row.submittedAt))} 접수`}</div>
    </li>)}</ul>}
  </section>
}
