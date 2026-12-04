import Link from 'next/link'
import { headers } from 'next/headers'
import { questStateLabel } from '@/entities/quest/contract'
import { participantCourses, participantQuests } from '@/entities/quest/web.server'
import { readActor } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { returnPath } from '@/shared/server/web-session/return-path'

export default async function Home({ searchParams }: { searchParams: Promise<{ signin?: string; next?: string }> }) {
  const actor = await readActor()
  const config = webSignInConfig()
  const hosted = config && (await headers()).get('host') === new URL(config.origin).host
  const { signin, next } = await searchParams
  const destination = returnPath(next)
  const [courses, quests] = actor
    ? await Promise.all([participantCourses(actor.accountId), participantQuests(actor.accountId)]) : [[], []]
  return <section className="sheet">
    <h1>LocationQuest</h1>
    {actor && <>
      <h2>코스</h2>
      {courses.length ? <ul className="operator-list">{courses.map(course => <li key={course.id}>
        <Link href={'/runs/' + course.id}>{course.title ?? '코스 ' + course.id.slice(0, 8)}</Link>
      </li>)}</ul> : <p>참가할 수 있는 코스가 없습니다.</p>}
      {quests.length > 0 && <><h2>내 미션</h2>
        <ul className="operator-list">{quests.map(quest => <li key={quest.id}>
          <Link href={'/quests/' + quest.id}>{quest.place}</Link>
          <div>{questStateLabel[quest.state]}{quest.unclaimed && ' · 받지 않은 보상'}</div>
        </li>)}</ul></>}
      <p><Link href="/places/report">장소 제보</Link></p>
    </>}
    {!actor && hosted && <form method="post" action={'/api/session/start' + (destination ? '?next=' + encodeURIComponent(destination) : '')}>
      <button type="submit">로그인</button>
    </form>}
    {!actor && !hosted && <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
    {!actor && hosted && signin === 'unlinked' && <p role="status">등록된 참가자 계정을 확인해 주세요.</p>}
    {!actor && hosted && signin === 'retry' && <p role="status">로그인을 마치지 못했습니다. 다시 시도해 주세요.</p>}
    <p><a href="/game-map/index.html">경안천 지도</a></p>
    {actor && <form method="post" action={hosted ? '/api/session/end' : '/api/local-session/end'}>
      <button className="secondary" type="submit">{hosted ? '로그아웃' : '시험 세션 종료'}</button>
    </form>}
  </section>
}
