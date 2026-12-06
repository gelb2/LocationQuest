import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { PlaceForm, placeOperationLabel } from '@/features/manage-places'
import { findPlaces, placeReportQueue } from '@/features/manage-places/web.server'
import { OutdatedCourses } from '@/features/manage-quests'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { hasRole, readOperator } from '@/shared/server/auth'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

export default async function AdminPlaces({ searchParams }: { searchParams: Promise<{ q?: string | string[]; after?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const asked = await searchParams
  const search = String(asked.q ?? '').trim().slice(0, 120), after = String(asked.after ?? '')
  const [places, queue, outdated, canPublish] = await Promise.all([findPlaces(search, uuid.test(after) ? after : undefined), placeReportQueue(),
    outdatedCourses(), hasRole(actor.accountId, 'quest_publisher')])
  const pending = queue.rows
  const more = (query: Record<string, string>) => '/admin/places?' + new URLSearchParams(Object.entries(query).filter(([, value]) => value))
  return <section className="sheet operator-sheet">
    <h1>장소 관리</h1>
    <OutdatedCourses courses={outdated} canPublish={canPublish} />
    <div className="quest-workspace">
      <section>
        <h2>{queue.total ? `검수할 제보 ${queue.total}건` : '검수할 제보'}</h2>
        {queue.total > pending.length && <p>{`먼저 들어온 ${pending.length}건을 보여 줍니다.`}</p>}
        {pending.length ? <ul className="operator-list">{pending.map(row => <li key={row.submissionId}>
          <Link href={'/admin/place-submissions/' + row.submissionId}>{row.name ?? '이름 없는 장소'}</Link>
          <div>{placeOperationLabel[row.operation]}</div>
        </li>)}</ul> : <p>검수할 제보가 없습니다.</p>}
        <h2>{search ? `‘${search}’ 장소 ${places.total}곳` : `공개 장소 ${places.total}곳`}</h2>
        <form action="/admin/places"><label className="filter">장소 이름<input type="search" name="q" defaultValue={search} maxLength={120} /></label></form>
        {places.rows.length ? <ul className="operator-list">{places.rows.map(place => <li key={place.id}>
          <Link href={'/admin/places/' + place.id}>{place.name}</Link>
          {place.paused && <div>새 발급 중지</div>}
        </li>)}</ul> : <p>{search ? '이름에 이 글자가 든 장소가 없습니다.' : '공개한 장소가 없습니다.'}</p>}
        {places.rows.length > 0 && places.rows.length < places.total && <p>{`${places.before + 1}–${places.before + places.rows.length}번째`}</p>}
        {(places.next || after) && <p className="back">
          {after && <a href={more({ q: search })}>처음부터</a>}{after && places.next && ' · '}
          {places.next && <a href={more({ q: search, after: places.next })}>다음 장소</a>}
        </p>}
      </section>
      <section className="quest-preview">
        <h2>새 장소</h2>
        <PlaceForm key={places.total} publish next="/admin/places" />
      </section>
    </div>
  </section>
}
