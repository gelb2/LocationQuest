import { notFound, redirect } from 'next/navigation'
import { QuestOfferPanel } from '@/features/start-quest'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const actor = await readActor()
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  if (!actor) redirect(signInPage('/runs/' + runId))
  const offer = await questOfferForRun(actor.accountId, runId)
  if (!offer) notFound()
  return <section className="sheet">
    <h1>미션</h1>
    <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : runId + ':' + offer.outcome} runId={runId} initial={offer} />
    <p><a href="/game-map/index.html">경안천 지도</a></p>
  </section>
}
