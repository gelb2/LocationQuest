import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { QuestOfferPanel } from '@/features/start-quest'
import { PlaceStill } from '@/entities/quest/place-still'
import { finishedPlaces, participantCourses } from '@/entities/quest/web.server'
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
  const [done, courses] = await Promise.all([finishedPlaces(actor.accountId, runId), participantCourses(actor.accountId)])
  const course = courses.find(item => item.id === runId)
  return <section className="sheet">
    <h1>{course?.title ?? '미션'}</h1>
    <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : runId + ':' + offer.outcome} runId={runId} initial={offer} />
    {course && <>
      <h2>찾은 장소 {done.length} / {course.places}</h2>
      <ul className="collection">
        {done.map(item => <li key={item.issueId}><Link href={'/quests/' + item.issueId}><PlaceStill place={item.place} /><span>{item.place}</span></Link></li>)}
        {Array.from({ length: Math.max(0, course.places - done.length) }, (_, index) => <li key={index} className="unseen" aria-label="아직 찾지 않은 장소">?</li>)}
      </ul>
    </>}
    <p><a href="/game-map/index.html?view=3d">다녀온 곳을 지도에서 보기</a></p>
  </section>
}
