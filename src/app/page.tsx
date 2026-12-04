import { createHash } from 'node:crypto'
import Link from 'next/link'
import { headers } from 'next/headers'
import { readActor } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'

export default async function Home({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const actor = await readActor()
  const config = webSignInConfig()
  const hosted = config && (await headers()).get('host') === new URL(config.origin).host ? config : undefined
  const run = hosted?.runId ?? createHash('md5').update('morning').digest('hex').replace(
    /^(........)(....)(....)(....)(............)$/u, '$1-$2-$3-$4-$5',
  )
  const outcome = (await searchParams).signin
  return <section className="sheet">
    <h1>{hosted ? 'LocationQuest' : '로컬 시험 코스'}</h1>
    {actor && <p><Link href={'/runs/' + run}>미션 목록</Link></p>}
    {actor && <p><Link href="/places/report">장소 제보</Link></p>}
    {!actor && hosted && <form method="post" action="/api/session/start">
      <button type="submit">로그인</button>
    </form>}
    {!actor && !hosted && <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
    {!actor && hosted && outcome === 'unlinked' && <p role="status">등록된 참가자 계정을 확인해 주세요.</p>}
    {!actor && hosted && outcome === 'retry' && <p role="status">로그인을 마치지 못했습니다. 다시 시도해 주세요.</p>}
    <p><a href="/game-map/index.html">경안천 지도</a></p>
    {actor && <form method="post" action={hosted ? '/api/session/end' : '/api/local-session/end'}>
      <button className="secondary" type="submit">{hosted ? '로그아웃' : '시험 세션 종료'}</button>
    </form>}
  </section>
}
