import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { JoinButton } from '@/features/anonymous-account'
import { openCourses } from '@/features/anonymous-account/web.server'
import { QuestOfferPanel } from '@/features/start-quest'
import { CourseFacts, CourseMap, courseMapFile, courseName, courseSpot, HowTo } from '@/entities/quest/course'
import { questStateLabel } from '@/entities/quest/contract'
import { courseJourney, currentEdition, offeredSpot, sharedCourse } from '@/entities/quest/journey.server'
import { FinishCard } from '@/entities/quest/finish-card'
import { PlaceStill, stillFile } from '@/entities/quest/place-still'
import { Ranking } from '@/entities/quest/ranking'
import { questRanking } from '@/entities/quest/web.server'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { webOrigin } from '@/shared/server/web-session/origin'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { ShareButton } from '@/shared/ui/ShareButton'
import { durationLabel } from '@/shared/ui/quest-time'

export async function generateMetadata({ params }: { params: Promise<{ runId: string }> }): Promise<Metadata> {
  const course = await params.then(item => item.runId).then(requireUuid).then(sharedCourse).catch(() => undefined)
  if (!course) return { title: '코스' }
  const description = `장소 ${course.places}곳을 걸어서 찾아가 표지판을 찍는 코스입니다.`
  return { title: course.title, description, openGraph: { title: course.title, description, images: '/share.jpg', siteName: 'LocationQuest', locale: 'ko_KR', type: 'website' } }
}

export default async function RunPage({ params, searchParams }: { params: Promise<{ runId: string }>; searchParams: Promise<{ retry?: string }> }) {
  const actor = await readActor()
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  const [offer, journey, ranking] = actor ? await Promise.all([questOfferForRun(actor.accountId, runId),
    courseJourney(actor.accountId, runId), questRanking(actor.accountId, runId)]) : []
  if (!journey || journey.paused) {
    const newer = await currentEdition(runId)
    if (newer) redirect('/runs/' + newer)
  }
  if (!actor || !offer || !journey) return intro(runId, actor?.accountId ?? null)
  const { title, places, steps, found } = journey
  const spots = offer.outcome === 'offer' ? await Promise.all([offer.offer, offer.missed].map(item => item && offeredSpot(item.action, item.place))) : []
  const reviewing = steps.filter(step => step.state === 'in_review').length
  const missed = steps.filter(step => ['expired', 'failed', 'cancelled'].includes(step.state)).length
  const total = found.reduce((sum, step) => sum + (step.seconds ?? 0), 0)
  const complete = places > 0 && found.length >= places
  const { region } = courseSpot(title)
  return <section className="sheet run">
    <div className="lead">
      <h1>{title ?? '미션'}</h1>
      {complete ? <div className="finish">
        <strong>코스 완주</strong>
        <p>{places}곳을 모두 찾았습니다. 걸린 시간은 모두 {durationLabel(total)}입니다.</p>
        {region && <p><Link href="/account#stamps">{region} 도장</Link>을 받았습니다.</p>}
      </div> : offer.outcome === 'no_candidate' ? <div className="finish ended">
        <strong>{journey.paused ? '코스 일시 중지' : '남은 미션 없음'}</strong>
        {journey.paused ? <p>운영자가 새 미션을 잠시 멈췄습니다. 찾은 장소는 그대로 남습니다.</p>
          : <p>{found.length}곳을 찾았습니다.{reviewing > 0 && ` 사진 ${reviewing}장을 심사하고 있습니다.`}{missed > 0 && ` ${missed}곳은 놓쳤습니다.`}</p>}
      </div> : <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : offer.issueId} runId={runId} initial={offer} spots={spots} retry={!!(await searchParams).retry}
        place={offer.outcome === 'open' ? steps.find(step => step.issueId === offer.issueId)?.place : undefined} />}
      {complete && <FinishCard title={(title ?? '코스') + ' 완주'} summary={`장소 ${places}곳 · 걸린 시간 ${durationLabel(total)}`} map={courseMapFile(title)}
        pictures={found.slice(0, 12).map(step => step.photoId ? '/api/evidence/' + step.photoId + '/preview' : stillFile(step.place))} />}
      {(complete || offer.outcome === 'no_candidate') && <ButtonLink secondary={complete} href="/">다른 코스 보기</ButtonLink>}
    </div>
    <div className="rest">
      <h2>찾은 장소 {found.length} / {places}</h2>
      <ul className="collection">
        {steps.map(step => <li key={step.issueId} className={step.state}><Link href={'/quests/' + step.issueId}>
          <PlaceStill place={step.place} />
          <span>{step.place}{step.state !== 'approved' && <em>{questStateLabel[step.state]}</em>}</span>
        </Link></li>)}
        {Array.from({ length: Math.max(0, places - steps.length) }, (_, index) => <li key={index} className="unseen" aria-label="아직 받지 않은 장소">?</li>)}
      </ul>
      {found.length > 0 && <p><a href="/game-map/index.html?view=3d">다녀온 곳을 지도에서 보기</a></p>}
      {ranking && ranking.length > 0 && <><h2>코스 순위</h2><Ranking entries={ranking.filter(entry => entry.rank <= 5 || entry.me)} /></>}
    </div>
  </section>
}

/** An open course before joining. Anything else asks for a sign-in or is not shown. */
async function intro(runId: string, accountId: string | null) {
  const origin = webOrigin()
  const hosted = origin && (await headers()).get('host') === new URL(origin).host
  const course = accountId || hosted ? (await openCourses(accountId, runId)).find(item => item.id === runId) : undefined
  if (!course && !accountId) redirect(signInPage('/runs/' + runId))
  if (!course) notFound()
  const name = courseName(course)
  return <section className="sheet run">
    <div className="lead">
      <CourseMap title={course.title} />
      <h1>{name}</h1>
      <CourseFacts title={course.title} places={course.places} />
      <JoinButton programId={course.programId} runId={runId} />
    </div>
    <div className="rest">
      <HowTo />
      <p className="back"><ShareButton path={'/runs/' + runId} text={name}>코스 공유</ShareButton></p>
    </div>
  </section>
}
