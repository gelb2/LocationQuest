import { accessReturnPath } from '@/shared/site-access/contract'
import { AccessForm } from './AccessForm'

export const metadata = { title: '접근 암호', openGraph: null, twitter: null, robots: { index: false, follow: false } }

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = accessReturnPath((await searchParams).next)
  return <main className="sheet entry access-entry">
    <p className="logo">LocationQuest</p>
    <h1>접근 암호</h1>
    <AccessForm next={next} />
  </main>
}
