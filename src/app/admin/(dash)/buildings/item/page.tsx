import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BuildingEditor, buildingKey } from '@/features/manage-buildings'
import { hasRole, readOperator } from '@/shared/server/auth'

export const metadata: Metadata = { title: '건물 편집' }

export default async function AdminBuilding({ searchParams }: { searchParams: Promise<{ key?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const key = String((await searchParams).key ?? '')
  if (!buildingKey.test(key)) notFound()
  return <section className="sheet operator-sheet bld-sheet">
    <h1>건물 편집</h1>
    <BuildingEditor itemKey={key} />
  </section>
}
