import type { Metadata } from 'next'
import Link from '@/shared/ui/Link'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { JoinButton } from '@/features/anonymous-account'
import { openCourses } from '@/features/anonymous-account/web.server'
import { EnterRace } from '@/features/race-friends'
import { QuestOfferPanel } from '@/features/start-quest'
import { CourseBoard, hasBoard } from '@/entities/quest/board'
import { courseBoards } from '@/entities/quest/course-boards'
import { CourseFacts, courseMapFile, courseName, courseShareImage, courseSpot, HowTo } from '@/entities/quest/course'
import { coursePath, courseSummary } from '@/entities/quest/course-facts'
import { courseFinished, questStateLabel } from '@/entities/quest/contract'
import { courseJourney, currentEdition, offeredSpot, sharedCourse } from '@/entities/quest/journey.server'
import { gameMapAt } from '@/entities/quest/game-map'
import { FinishCard } from '@/entities/quest/finish-card'
import { PlaceStill, stillFile } from '@/entities/quest/place-still'
import { PersonalMark, personalNote } from '@/entities/quest/personal-mark'
import { Race } from '@/entities/quest/race'
import { Ranking } from '@/entities/quest/ranking'
import { courseRace, questRanking } from '@/entities/quest/web.server'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { webOrigin } from '@/shared/server/web-session/origin'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { Icon } from '@/shared/ui/Icon'
import { JsonLd } from '@/shared/ui/JsonLd'
import { ShareButton } from '@/shared/ui/ShareButton'
import { durationLabel } from '@/shared/ui/quest-time'
import { ownPersonalCourse } from '@/entities/quest/server/personal-places'
import { fullGame } from '@/shared/service'
import { LineIcon } from '@/shared/ui/LineIcon'
import { Say, SayTitle, When } from '@/shared/ui/Say'

/** A course anyone can join is found by search under its plain address. A race link shows the sender's name, so it is not. */
export async function generateMetadata({ params, searchParams }: { params: Promise<{ runId: string }>; searchParams: Promise<{ with?: string }> }): Promise<Metadata> {
  if (!fullGame()) return { title: '내 코스', robots: { index: false } }
  const runId = await params.then(item => requireUuid(item.runId)).catch(() => undefined)
  const course = runId && await sharedCourse(runId).catch(() => undefined)
  if (!runId || !course) return { title: '코스', robots: { index: false } }
  const description = courseSummary(course.title, course.places), path = coursePath(runId)
  return { title: course.title, description, alternates: { canonical: path }, ...((await searchParams).with ? { robots: { index: false } } : {}),
    openGraph: { title: course.title, description, url: path, images: courseShareImage(course.title), siteName: 'LocationQuest', locale: 'ko_KR', type: 'website' } }
}

export default async function RunPage({ params, searchParams }: { params: Promise<{ runId: string }>; searchParams: Promise<{ retry?: string; with?: string }> }) {
  const actor = await readActor()
  const runId = await params.then(item => item.runId).then(requireUuid).catch(() => notFound())
  if (!fullGame()) return servicePersonalCourse(actor?.accountId, runId)
  const { retry, with: sender } = await searchParams, code = sender && /^[0-9a-f]{12}$/u.test(sender) ? sender : null
  // Everything this participant's screen reads goes together. [공개 코스 자료](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#공개-코스-자료)
  const [offer, journey, ranking, race = []] = actor ? await Promise.all([questOfferForRun(actor.accountId, runId),
    courseJourney(actor.accountId, runId), questRanking(actor.accountId, runId), courseRace(actor.accountId, runId, null)]) : []
  // A personal course is its maker's alone: no course ranking, stamp or race. [개인 코스](../../../../USER-LLM-CANON.md#개인-코스)
  const personal = journey?.personal
  if (!journey || journey.paused) {
    const newer = await currentEdition(runId)
    if (newer) redirect('/runs/' + newer + (code ? '?with=' + code : ''))
  }
  if (!actor || !offer || !journey) return intro(runId, actor?.accountId ?? null, code)
  const { title, places, steps, found, skipped } = journey
  const spots = offer.outcome === 'offer' ? await Promise.all([offer.offer, offer.missed].map(item => item && offeredSpot(item.action, item.place))) : []
  const reviewing = steps.filter(step => step.state === 'in_review').length
  const missed = steps.filter(step => ['expired', 'failed', 'cancelled'].includes(step.state)).length
  const me = race.find(runner => runner.me), total = me?.finds.at(-1) ?? 0
  const complete = courseFinished(places, found.length, skipped)
  const panel = (complete ? !!retry && offer.outcome === 'offer' : offer.outcome !== 'no_candidate')
  const { region, start } = courseSpot(title), map = start && gameMapAt(start, { run: runId })
  return <section className="sheet run">
    <div className="lead">
      <h1>{title ?? '미션'}</h1>
      {personal && <><PersonalMark client={personal.client} /><p>{personalNote}</p></>}
      {complete ? <div className="finish">
        <strong><Icon name="flag" />코스 완주</strong>
        <p>{skipped ? `첫 미션부터 ${durationLabel(total)} 만에 ${places}곳 중 ${found.length}곳을 찾았습니다. ${skipped}곳은 건너뛰었습니다.`
          : `첫 미션부터 ${durationLabel(total)} 만에 ${places}곳을 모두 찾았습니다.`}</p>
        {region && !personal && <p><Link href="/account#stamps">{region} 도장</Link>을 받았습니다.</p>}
        {!panel && offer.outcome === 'offer' && offer.offer.retry && <p><Link href={'/runs/' + runId + '?retry=1'}>건너뛴 장소 한 번 더 하기 · {offer.offer.place}</Link></p>}
      </div> : offer.outcome === 'no_candidate' ? <div className="finish ended">
        <strong>{journey.paused ? '코스 일시 중지' : '남은 미션 없음'}</strong>
        {journey.paused ? <p>운영자가 새 미션을 잠시 멈췄습니다. 찾은 장소는 그대로 남습니다.</p>
          : <p>{found.length}곳을 찾았습니다.{reviewing > 0 && ` 사진 ${reviewing}장을 심사하고 있습니다.`}{missed > 0 && ` ${missed}곳은 놓쳤습니다.`}{skipped > 0 && ` ${skipped}곳은 건너뛰었습니다.`}</p>}
      </div> : null}
      {panel && offer.outcome !== 'no_candidate' && <QuestOfferPanel key={offer.outcome === 'offer' ? offer.offer.offerToken : offer.issueId} runId={runId} initial={offer} spots={spots} retry={!!retry}
        skipped={steps.filter(step => step.state === 'skipped').map(step => step.place)}
        place={offer.outcome === 'open' ? steps.find(step => step.issueId === offer.issueId)?.place : undefined} />}
      {complete && <FinishCard title={(title ?? '코스') + ' 완주'} summary={`${skipped ? `장소 ${places}곳 중 ${found.length}곳` : `장소 ${places}곳`} · 걸린 시간 ${durationLabel(total)}`} map={courseMapFile(title)} spots={Object.values(courseBoards[title ?? ''] ?? {})}
        pictures={found.slice(0, 12).map(step => step.photoId ? '/api/evidence/' + step.photoId + '/preview' : stillFile(step.place, step.spot))} />}
      {(complete || offer.outcome === 'no_candidate') && <ButtonLink secondary={complete} href="/#courses">다른 코스 보기</ButtonLink>}
    </div>
    <div className="rest">
      <h2>찾은 장소 {found.length} / {places}</h2>
      {hasBoard({ id: runId, title }) && <CourseBoard course={{ id: runId, title }} steps={steps} offered={offer.outcome === 'offer' ? offer.offer.place : undefined} ended={offer.outcome === 'no_candidate'} />}
      {steps.length > 0 && <ul className="collection">
        {steps.map(step => <li key={step.issueId} className={step.state}><a href={'/quests/' + step.issueId}>
          <PlaceStill place={step.place} spot={step.spot} />
          <span>{step.place}{step.state !== 'approved' && <em>{questStateLabel[step.state]}</em>}</span>
        </a></li>)}
      </ul>}
      {map && <p><a className="button secondary wide" href={map}>3D 지도에서 보기</a></p>}
      {!personal && <>
        <h2>친구와 겨루기</h2>
        {code && code !== me?.code && <EnterRace runId={runId} code={code} />}
        {race.length > 1 ? <Race runners={race} places={places} /> : <p>주소를 받은 친구가 참가하면 서로의 찾은 수와 시간이 여기에 나옵니다.</p>}
        {me && <ShareButton path={'/runs/' + runId + '?with=' + me.code} text={(title ?? '이 코스') + '에서 겨뤄요.'}>겨루기 주소 보내기</ShareButton>}
        {ranking && ranking.length > 0 && <><h2>코스 순위</h2><Ranking entries={ranking.filter(entry => entry.rank <= 5 || entry.me)} /></>}
      </>}
    </div>
  </section>
}

/** An open course before joining. Anything else asks for a sign-in or is not shown. */
async function intro(runId: string, accountId: string | null, code: string | null) {
  const origin = webOrigin()
  const hosted = origin && (await headers()).get('host') === new URL(origin).host
  const course = accountId || hosted ? (await openCourses(accountId, runId)).find(item => item.id === runId) : undefined
  if (!course && !accountId) redirect(signInPage('/runs/' + runId))
  if (!course) notFound()
  const race = code ? await courseRace(null, runId, code) : []
  const name = courseName(course), { start } = courseSpot(name), map = start && gameMapAt(start, { run: runId })
  return <section className="sheet run">
    <JsonLd data={{ '@type': 'TouristTrip', name, description: courseSummary(course.title, course.places), itinerary: { '@type': 'ItemList', numberOfItems: course.places },
      ...(origin && { url: origin + coursePath(runId), image: origin + courseShareImage(course.title).url }) }} />
    <div className="lead">
      <CourseBoard course={course} />
      <h1>{name}</h1>
      <CourseFacts title={course.title} places={course.places} />
      {race.length > 0 && <><Race runners={race} places={course.places} /><p>참가하면 {race[0].name}님과 서로의 찾은 수와 시간을 봅니다.</p></>}
      <JoinButton programId={course.programId} runId={runId} race={race[0]?.code} guest={!accountId} />
      {!accountId && <p className="links"><Link href={'/login?next=' + encodeURIComponent(coursePath(runId))}>로그인하고 이어 하기</Link></p>}
    </div>
    <div className="rest">
      <HowTo title={course.title} />
      {map && <p><a className="button secondary wide" href={map}>3D 지도에서 둘러보기</a></p>}
      <p className="back"><ShareButton path={'/runs/' + runId} text={name}>코스 공유</ShareButton></p>
    </div>
  </section>
}

/** While the game is paused only one's own personal course opens: its places in walking order and the map at the first of them. */
async function servicePersonalCourse(accountId: string | undefined, runId: string) {
  // Any other course, an old shared address among them, goes to the first screen with the city maps.
  const course = accountId && await ownPersonalCourse(accountId, runId)
  if (!course) redirect('/')
  const [start] = course.places
  return <div className="s-page s-course">
    <SayTitle text="내 코스" />
    <p className="s-back"><Link href="/account"><LineIcon name="back" /><Say text="내 코스" /></Link></p>
    <h1>{course.name}</h1>
    <p className="s-lede"><Say text="{CLIENT}에서 {DATE} 만든 개인 코스 · 장소 {N}곳" values={{ CLIENT: course.client, DATE: <When iso={new Date(course.createdAt).toISOString()} />, N: course.places.length }} /></p>
    <ol className="s-stops">{course.places.map((place, index) => <li key={index}><span className="s-num">{index + 1}</span><span>{place.name}<small><Say text={place.kind} /></small></span></li>)}</ol>
    {start && <a className="s-button" href={gameMapAt(start, { run: runId })}><Say text="3D 지도에서 보기" /><LineIcon name="arrow" /></a>}
  </div>
}
