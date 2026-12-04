import Link from 'next/link'
import { headers } from 'next/headers'
import { questStateLabel } from '@/entities/quest/contract'
import { participantCourses, participantQuests } from '@/entities/quest/web.server'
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
  const [courses, quests] = actor
    ? await Promise.all([participantCourses(actor.accountId), participantQuests(actor.accountId)]) : [[], []]
  const joinable = actor || hosted ? await openCourses(actor?.accountId ?? null) : []
  return <section className="sheet">
    <h1>LocationQuest</h1>
    {joinable.length > 0 && <><h2>참가할 수 있는 코스</h2>
      <ul className="operator-list">{joinable.map(course => <li key={course.id}>
        <p><strong>{course.title ?? '코스 ' + course.id.slice(0, 8)}</strong></p>
        <JoinButton programId={course.programId} runId={course.id} />
      </li>)}</ul></>}
    {actor && <>
      <h2>참가 중인 코스</h2>
      {courses.length ? <ul className="operator-list">{courses.map(course => <li key={course.id}>
        <Link href={'/runs/' + course.id}>{course.title ?? '코스 ' + course.id.slice(0, 8)}</Link>
      </li>)}</ul> : <p>참가 중인 코스가 없습니다.</p>}
      {quests.length > 0 && <><h2>내 미션</h2>
        <ul className="operator-list">{quests.map(quest => <li key={quest.id}>
          <Link href={'/quests/' + quest.id}>{quest.place}</Link>
          <div>{questStateLabel[quest.state]}{quest.unclaimed && ' · 받지 않은 보상'}</div>
        </li>)}</ul></>}
      <p><Link href="/places/report">장소 제보</Link></p>
    </>}
    {hosted && <p><Link href="/account">{actor ? '내 계정' : '로그인'}</Link></p>}
    {!actor && webSignInConfig() && hosted && destination && <form method="post" action={'/api/session/start?next=' + encodeURIComponent(destination)}>
      <button className="secondary" type="submit">SNS로 로그인하고 이어가기</button>
    </form>}
    {!actor && !hosted && <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
    {!actor && hosted && signin === 'unlinked' && <p role="status">연동된 계정이 없습니다. 참가한 뒤 내 계정에서 SNS를 연동하세요.</p>}
    {!actor && hosted && signin === 'retry' && <p role="status">로그인을 마치지 못했습니다. 다시 시도해 주세요.</p>}
    <p><a href="/game-map/index.html">경안천 지도</a></p>
    {actor && !hosted && <form method="post" action="/api/local-session/end">
      <button className="secondary" type="submit">시험 세션 종료</button>
    </form>}
  </section>
}
