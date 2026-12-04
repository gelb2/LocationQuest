import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PlaceForm, placeOperationLabel } from '@/features/manage-places'
import { listPlaces, pendingPlaceSubmissions } from '@/features/manage-places/web.server'
import { hasRole, readActor } from '@/shared/server/auth'

export default async function AdminPlaces() {
  const actor = await readActor()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const [places, pending] = await Promise.all([listPlaces(true), pendingPlaceSubmissions()])
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin">운영 관리</Link></nav>
    <h1>장소 관리</h1>
    <div className="quest-workspace">
      <section>
        <h2>새 장소</h2>
        <PlaceForm key={places.length} publish next="/admin/places" />
      </section>
      <section className="quest-preview">
        <h2>검수할 제보</h2>
        {pending.length ? <ul className="operator-list">{pending.map(row => <li key={row.submissionId}>
          <Link href={'/admin/place-submissions/' + row.submissionId}>{row.name ?? '이름 없는 장소'}</Link>
          <div>{placeOperationLabel[row.operation]}</div>
        </li>)}</ul> : <p>검수할 제보가 없습니다.</p>}
        <h2>공개 장소</h2>
        {places.length ? <ul className="operator-list">{places.map(place => <li key={place.id}>
          <Link href={'/admin/places/' + place.id}>{place.name}</Link>
          <div>{place.areaCode}{place.paused && ' · 새 발급 중지'}</div>
        </li>)}</ul> : <p>공개한 장소가 없습니다.</p>}
      </section>
    </div>
  </section>
}
