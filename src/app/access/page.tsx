import { redirect } from 'next/navigation'
import { accessReturnPath } from '@/shared/site-access/contract'

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  redirect(accessReturnPath((await searchParams).next))
}
