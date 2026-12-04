import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { QuestOfferPanel } from '@/features/start-quest'
import { questStateLabel } from '@/entities/quest/contract'
import { courseJourney, offeredSpot } from '@/entities/quest/journey.server'
import { FoundPhoto } from '@/entities/quest/place-still'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { durationLabel } from '@/shared/ui/quest-time'

export default async function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  const actor = await readActor()
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  if (!actor) redirect(signInPage('/runs/' + runId))
  const [offer, journey] = await Promise.all([questOfferForRun(actor.accountId, runId), courseJourney(actor.accountId, runId)])
  if (!offer || !journey) notFound()
  const { title, places, steps, found } = journey
  const spot = offer.outcome === 'offer' ? await offeredSpot(offer.offer.action, offer.offer.place) : undefined
  const reviewing = steps.filter(step => step.state === 'in_review').length
  const missed = steps.filter(step => ['expired', 'failed', 'cancelled'].includes(step.state)).length
  const complete = places > 0 && found.length >= places
  return <section className="sheet run">
    <div className="lead">
      <h1>{title ?? '미션'}</h1>
      {complete ? <div className="finish">
        <strong>코스 완주</strong>
        <p>{places}곳을 모두 찾았습니다. 미션 시간은 모두 {durationLabel(found.reduce((sum, step) => sum + (step.seconds ?? 0), 0))}입니다.</p>
      </div> : offer.outcome === 'no_candidate' ? <div className="finish ended">
        <strong>{journey.paused ? '코스 일시 중지' : '남은 미션 없음'}</strong>
        {journey.paused ? <p>운영자가 새 미션을 잠시 멈췄습니다. 찾은 장소는 그대로 남습니다.</p>
          : <p>{found.length}곳을 찾았습니다.{reviewing > 0 && ` 사진 ${reviewing}장을 심사하고 있습니다.`}{missed > 0 && ` ${missed}곳은 놓쳤습니다.`}</p>}
      </div> : <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : offer.issueId} runId={runId} initial={offer} spot={spot}
        place={offer.outcome === 'open' ? steps.find(step => step.issueId === offer.issueId)?.place : undefined} />}
      {(complete || offer.outcome === 'no_candidate') && <ButtonLink href="/">다른 코스 보기</ButtonLink>}
    </div>
    <div className="rest">
      <h2>찾은 장소 {found.length} / {places}</h2>
      <ul className="collection">
        {steps.map(step => <li key={step.issueId} className={step.state}><Link href={'/quests/' + step.issueId}>
          <FoundPhoto place={step.place} photoId={step.state === 'approved' ? step.photoId : null} />
          <span>{step.place}{step.state !== 'approved' && <em>{questStateLabel[step.state]}</em>}</span>
        </Link></li>)}
        {Array.from({ length: Math.max(0, places - steps.length) }, (_, index) => <li key={index} className="unseen" aria-label="아직 받지 않은 장소">?</li>)}
      </ul>
      {found.length > 0 && <p><a href="/game-map/index.html?view=3d">다녀온 곳을 지도에서 보기</a></p>}
    </div>
  </section>
}
