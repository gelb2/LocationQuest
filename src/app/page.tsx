import Link from 'next/link'
import { headers } from 'next/headers'
import { questStateLabel } from '@/entities/quest/contract'
import { PlaceStill } from '@/entities/quest/place-still'
import { claimedPoints, participantCourses, participantQuests } from '@/entities/quest/web.server'
import { JoinButton } from '@/features/anonymous-account'
import { openCourses } from '@/features/anonymous-account/web.server'
import { readActor } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { webOrigin } from '@/shared/server/web-session/origin'
import { returnPath } from '@/shared/server/web-session/return-path'

export default async function Home({ searchParams }: { searchParams: Promise<{ signin?: string; next?: string }> }) {
  const actor = await readActor()
  const origin = webOrigin()
  const hosted = origin && (await headers()).get('host') === new URL(origin).host
  const { signin, next } = await searchParams
  const destination = returnPath(next)
  const [courses, quests, points] = actor
    ? await Promise.all([participantCourses(actor.accountId), participantQuests(actor.accountId), claimedPoints(actor.accountId)]) : [[], [], 0]
  const joinable = actor || hosted ? await openCourses(actor?.accountId ?? null) : []
  const current = quests.find(quest => quest.state === 'issued' || quest.state === 'needs_resubmission')
  const past = quests.filter(quest => quest !== current)
  return <section className="sheet home">
    <PlaceStill place={current?.place} />
    {points > 0 && <p className="score"><span>모은 시험 점수</span><strong>{points.toLocaleString('ko-KR')}점</strong></p>}
    {current && <>
      <h1>{current.place}</h1>
      <p>{questStateLabel[current.state]}</p>
      <Link className="button" href={'/quests/' + current.id}>미션 열기</Link>
    </>}
    {!current && !courses.length && !joinable.length && <h1>LocationQuest</h1>}
    {courses.map((course, index) => {
      const Title = index || current ? 'h2' : 'h1'
      const name = course.title ?? '코스 ' + course.id.slice(0, 8)
      return <div className="course" key={course.id}>
        <Title>{name}</Title>
        <p>장소 {course.places}곳 중 {course.done}곳 완료</p>
        <progress max={course.places || 1} value={course.done} aria-label={name + ' 진행'} />
        <Link className={current || index ? 'button secondary' : 'button'} href={'/runs/' + course.id}>{current ? '코스 보기' : '다음 미션 받기'}</Link>
      </div>
    })}
    {joinable.map((course, index) => {
      const Title = index || courses.length ? 'h2' : 'h1'
      return <div className="course" key={course.id}>
        <Title>{course.title ?? '코스 ' + course.id.slice(0, 8)}</Title>
        <p>장소 {course.places}곳을 찾아가 사진을 찍습니다. 가입하지 않아도 참가할 수 있습니다.</p>
        <JoinButton programId={course.programId} runId={course.id} />
      </div>
    })}
    {past.length > 0 && <><h2>지난 미션</h2>
      <ul className="operator-list">{past.map(quest => <li key={quest.id}>
        <Link href={'/quests/' + quest.id}>{quest.place}</Link>
        <div>{questStateLabel[quest.state]}{quest.unclaimed && ' · 받지 않은 보상'}</div>
      </li>)}</ul></>}
    <nav className="links">
      <a href="/game-map/index.html?view=3d">경안천 지도</a>
      {actor && <Link href="/places/report">장소 제보</Link>}
      {hosted && <Link href="/account">{actor ? '내 계정' : '로그인'}</Link>}
    </nav>
    {!actor && webSignInConfig() && hosted && destination && <form method="post" action={'/api/session/start?next=' + encodeURIComponent(destination)}>
      <button className="secondary" type="submit">SNS로 로그인하고 이어가기</button>
    </form>}
    {!actor && !hosted && <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
    {!actor && hosted && signin === 'unlinked' && <p role="status">연동된 계정이 없습니다. 참가한 뒤 내 계정에서 SNS를 연동하세요.</p>}
    {!actor && hosted && signin === 'retry' && <p role="status">로그인을 마치지 못했습니다. 다시 시도해 주세요.</p>}
    {actor && !hosted && <form method="post" action="/api/local-session/end">
      <button className="secondary" type="submit">시험 세션 종료</button>
    </form>}
  </section>
}
