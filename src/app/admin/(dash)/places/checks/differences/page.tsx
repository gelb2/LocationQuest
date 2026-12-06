import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { FeatureCard } from '@/features/manage-places'
import { sourceDifferences } from '@/features/manage-places/field-checks.server'
import { hasRole, readOperator } from '@/shared/server/auth'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

/** Features the place showed differently or not at all, with the files that said otherwise, the newest check first. */
export default async function SourceDifferences({ searchParams }: { searchParams: Promise<{ before?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const before = String((await searchParams).before ?? '')
  const differences = await sourceDifferences(uuid.test(before) ? before : undefined)
  return <section className="sheet operator-sheet narrow">
    <nav aria-label="운영 경로"><Link href="/admin/places/checks">현장 확인 할 일</Link></nav>
    <h1>{`원천 차이 ${differences.total}건`}</h1>
    {differences.items.length ? <ul className="operator-list">{differences.items.map(item => <FeatureCard key={item.feature.id}
      place={{ id: item.placeId, name: item.place, address: null, spots: [], features: [] }} feature={item.feature} heading={item.place} open />)}</ul>
      : <p>현장과 다르거나 현장에 없는 특징이 없습니다.</p>}
    {(differences.next || before) && <p className="back">
      {before && <Link href="/admin/places/checks/differences">처음부터</Link>}{before && differences.next && ' · '}
      {differences.next && <Link href={'/admin/places/checks/differences?before=' + differences.next}>다음 차이</Link>}
    </p>}
  </section>
}
