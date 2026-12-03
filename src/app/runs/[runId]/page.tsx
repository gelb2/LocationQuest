import { notFound, redirect } from 'next/navigation'
import { StartQuestButton } from '@/features/start-quest'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  if (!await readActor()) redirect('/')
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  return <section className="sheet">
    <h1>로컬 시험 코스</h1>
    <p>공원 입구와 시장 표지판을 확인하는 시험입니다.</p>
    <StartQuestButton runId={runId} />
    <p><a href="/game-map/index.html">경안천 지도</a></p>
  </section>
}
