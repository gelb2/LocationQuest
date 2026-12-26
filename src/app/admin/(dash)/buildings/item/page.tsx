import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BuildingEditor } from '@/features/manage-buildings'
import { isBuildingKey } from '@/shared/buildings/contract.mjs'
import { hasRole, readOperator } from '@/shared/server/auth'

export const metadata: Metadata = { title: '건물 편집' }

export default async function AdminBuilding({ searchParams }: { searchParams: Promise<{ key?: string | string[]; tile?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const asked = await searchParams
  const key = String(asked.key ?? ''), tile = String(asked.tile ?? '')
  if (!isBuildingKey(key)) notFound()
  return <section className="sheet operator-sheet bld-sheet">
    <h1>건물 편집</h1>
    <BuildingEditor itemKey={key} tileHint={/^-?[0-9]+_-?[0-9]+$/u.test(tile) ? tile : undefined} />
  </section>
}
