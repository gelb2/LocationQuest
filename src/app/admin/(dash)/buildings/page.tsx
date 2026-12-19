import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BuildingsHome } from '@/features/manage-buildings'
import { hasRole, readOperator } from '@/shared/server/auth'

export const metadata: Metadata = { title: '건물' }

export default async function AdminBuildings() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  return <section className="sheet operator-sheet bld-sheet">
    <h1>건물</h1>
    <BuildingsHome />
  </section>
}
