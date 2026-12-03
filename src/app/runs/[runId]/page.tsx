import { notFound, redirect } from 'next/navigation'
import { QuestOfferPanel } from '@/features/start-quest'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const actor = await readActor()
  if (!actor) redirect('/')
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  const offer = await questOfferForRun(actor.accountId, runId)
  if (!offer) notFound()
  return <section className="sheet">
    <h1>로컬 시험 코스</h1>
    <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : runId + ':' + offer.outcome} runId={runId} initial={offer} />
    <p><a href="/game-map/index.html">경안천 지도</a></p>
  </section>
}
