import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from '@/shared/ui/Link'
import { courseFinished, questStateLabel } from '@/entities/quest/contract'
import { CourseBoard, hasBoard, Steps } from '@/entities/quest/board'
import { byListing, cardFacts, CourseFacts, courseMapFile, courseName, courseOfTheDay, courseSpot, HowTo } from '@/entities/quest/course'
import { courseFacts } from '@/entities/quest/course-facts'
import { CoursePicker, type ListedCourse } from '@/entities/quest/course-picker'
import { walkedCourses } from '@/entities/quest/journey.server'
import { MissionMap } from '@/entities/quest/mission-map'
import { PersonalMark } from '@/entities/quest/personal-mark'
import { claimedPoints, ownedQuest, participantCourses, participantQuests, participantRecord } from '@/entities/quest/web.server'
import { JoinButton } from '@/features/anonymous-account'
import { AiApps } from '@/features/quest-mcp'
import { mcpConfig } from '@/features/quest-mcp/web.server'
import { openCourses } from '@/features/anonymous-account/web.server'
import { QuestTimer } from '@/features/submit-evidence'
import { atWebOrigin, readActor } from '@/shared/server/auth'
import { askedTongue, shareMetadata, shareTongue } from '@/shared/server/share-card.mjs'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { returnPath } from '@/shared/server/web-session/return-path'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { cityMaps } from '@/shared/ui/city-maps'
import { Icon } from '@/shared/ui/Icon'
import { InstallButton } from '@/shared/ui/InstallButton'
import { JsonLd } from '@/shared/ui/JsonLd'
import { SignOutForm } from '@/shared/ui/SignOutForm'
import { homeMetadata, siteDescription } from '@/shared/ui/site'
import { webOrigin } from '@/shared/server/web-session/origin'

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }): Promise<Metadata> {
  const query = new URLSearchParams([(await searchParams).lang ?? []].flat().map(value => ['lang', value]))
  return { ...homeMetadata, description: siteDescription, ...shareMetadata(shareTongue(query, (await headers()).get('accept-language')), !!askedTongue(query)) }
}

export default async function Home({ searchParams }: { searchParams: Promise<{ signin?: string; next?: string; region?: string }> }) {
  const actor = await readActor()
  const hosted = await atWebOrigin()
  const { signin, next, region } = await searchParams
  const origin = webOrigin(), mcp = mcpConfig()
  const destination = returnPath(next)
  // The three reads every screen needs go together. Points, finished courses, the streak and the open mission exist only after
  // a first mission, so they wait for it and are read together too.
  const [joined, quests, opened] = await Promise.all([actor ? participantCourses(actor.accountId) : [], actor ? participantQuests(actor.accountId) : [],
    actor || hosted ? openCourses(actor?.accountId ?? null) : []])
  const missions = quests.filter(quest => quest.state === 'issued' || quest.state === 'needs_resubmission')
  const [points, walked, record, running] = actor && quests.length ? await Promise.all([claimedPoints(actor.accountId), walkedCourses(actor.accountId),
    participantRecord(actor.accountId), missions[0] ? ownedQuest(actor.accountId, missions[0].id) : undefined]) : [0, [] as string[], undefined, undefined]
  const open = [...opened].sort(byListing)
  const reviewing = quests.filter(quest => quest.state === 'in_review').length
  const rewards = quests.filter(quest => quest.unclaimed)
  const courses = joined.sort((a, b) => Number(walked.includes(a.id)) - Number(walked.includes(b.id)) || byListing(a, b))
  const [mission] = missions
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)
  const streak = record && record.days.at(-1)?.date !== today ? record.currentStreak : 0
  const course = mission ? undefined : courses.find(item => !walked.includes(item.id) && !courseFinished(item.places, item.done, item.skipped))
  const daily = courseOfTheDay(open, today)
  const first = mission || course ? undefined : quests.length ? daily : open[0]
  const listed: ListedCourse[] = [...courses.filter(item => item !== course).map(item => {
    const complete = courseFinished(item.places, item.done, item.skipped), ended = walked.includes(item.id)
    return { ...listedCourse(item), state: complete ? 'done' as const : ended ? 'ended' as const : 'started' as const, found: item.done, ...(item.personal && { personal: true as const }) }
  }), ...open.filter(item => item !== first).map(item => ({ ...listedCourse(item), state: 'new' as const, ...(item === daily && { today: true as const }) }))]
  return <section className="sheet home">
    <JsonLd data={{ '@type': 'WebSite', name: 'LocationQuest', description: siteDescription, inLanguage: 'ko', ...(origin && { url: origin + '/' }) }} />
    <div className="lead">
      {mission ? <MissionMap place={mission.place} entrance={running?.entrance} spot={running?.spot} />
        : course ? hasBoard(course) && <CourseBoard course={course} steps={quests} />
        : first && <CourseBoard course={first} />}
      {mission && <>
        <h1>{mission.place}</h1>
        {mission.state !== 'issued' && <p role="status" className={'state ' + mission.state}>{questStateLabel[mission.state]}</p>}
        {running && <QuestTimer issueId={running.issueId} serverNow={running.serverNow} deadlineAt={running.deadlineAt} />}
        <ButtonLink href={'/quests/' + mission.id}>미션 열기</ButtonLink>
      </>}
      {course && <>
        <h1>{courseName(course)}</h1>
        {course.personal && <PersonalMark />}
        <Steps name={courseName(course)} done={course.done} places={course.places} />
        {streak > 0 && <p>오늘 한 곳을 찾으면 연속 {streak + 1}일입니다.</p>}
        <ButtonLink href={'/runs/' + course.id}>다음 미션 보기</ButtonLink>
      </>}
      {first && <>
        <h1>{courseName(first)}</h1>
        {quests.length > 0 && <p className="state">오늘의 코스</p>}
        <CourseFacts title={first.title} places={first.places} />
        <JoinButton programId={first.programId} runId={first.id} guest={!actor} />
      </>}
      {!mission && !course && !first && <h1>LocationQuest</h1>}
      <a className="button secondary city-map" href={cityMaps.seoul}>서울시 지도 열기</a>
      {!quests.length && <HowTo title={first?.title} />}
    </div>
    <div className="rest">
      {(points > 0 || rewards.length > 0) && <p className="score"><span><Icon name="star" />모은 점수{record && record.currentStreak > 1 && ` · 연속 ${record.currentStreak}일`}</span><strong>{points.toLocaleString('ko-KR')}점</strong></p>}
      {rewards.length > 0 && <><h2>새로 성공한 미션</h2>
        <ul className="rows">{rewards.map(quest => <li key={quest.id}><a href={'/quests/' + quest.id}>{quest.place}</a><span>점수 받기</span></li>)}</ul></>}
      {reviewing > 0 && <p className="back"><Link href="/account">심사 중인 사진 {reviewing}장</Link></p>}
      {missions.length > 1 && <><h2>진행 중인 다른 미션</h2>
        <ul className="rows">{missions.slice(1).map(quest => <li key={quest.id}><a href={'/quests/' + quest.id}>{quest.place}</a><span>{questStateLabel[quest.state]}</span></li>)}</ul></>}
      {listed.length > 0 && <><h2 id="courses">{mission || course || first ? '다른 코스' : '코스'}</h2><CoursePicker key={region} courses={listed} near={region} /></>}
      {quests.length > 0 && <InstallButton />}
      {mcp && <AiApps address={mcp.resource} />}
      <nav className="links" aria-label="다른 화면">
        {actor && <Link href="/places/report">장소 제보</Link>}
        {!actor && hosted && <Link href="/login">로그인</Link>}
      </nav>
      {!actor && webSignInConfig() && hosted && destination && <form method="post" action={'/api/session/start?next=' + encodeURIComponent(destination)}>
        <button className="secondary" type="submit">SNS로 로그인하고 이어가기</button>
      </form>}
      {!actor && !hosted && <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
      {!actor && hosted && signin === 'unlinked' && <p role="status">연동된 계정이 없습니다. 참가한 뒤 내 기록에서 SNS를 연동하세요.</p>}
      {!actor && hosted && signin === 'retry' && <p role="status">로그인을 마치지 못했습니다. 다시 시도하세요.</p>}
      {actor && !hosted && <SignOutForm action="/api/local-session/end" label="시험 세션 종료" className="secondary" />}
    </div>
  </section>
}

/** What a card shows, as values only: the picker draws the card. A field without a value is left out rather than sent empty. */
function listedCourse(course: { id: string; title: string | null; places: number }) {
  const { start, region } = courseSpot(course.title), { minutes } = courseFacts(course.title, course.places), facts = cardFacts(course.title, course.places)
  return { id: course.id, name: courseName(course), image: courseMapFile(course.title, true), places: course.places,
    ...(region && { region }), ...(start && { start }), ...(minutes !== undefined && { minutes }), ...(facts && { facts }) }
}
