import { accessReturnPath } from '@/shared/site-access/contract'
import { fullGame } from '@/shared/service'
import { AccessForm } from './AccessForm'

export const metadata = { title: '접근 암호', openGraph: null, twitter: null, robots: { index: false, follow: false } }

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = accessReturnPath((await searchParams).next)
  // The paused site draws the gate in its own style (src/app/service.css).
  if (!fullGame()) return <div className="s-site s-gate">
    <main className="s-main">
      <p className="s-mark">LocationQuest</p>
      <h1>접근 암호</h1>
      <AccessForm next={next} />
    </main>
  </div>
  return <main className="sheet entry access-entry">
    <p className="logo">LocationQuest</p>
    <h1>접근 암호</h1>
    <AccessForm next={next} />
  </main>
}
