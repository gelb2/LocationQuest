import { createHash } from 'node:crypto'
import Link from 'next/link'
import { readActor } from '@/shared/server/auth'

export default async function Home() {
  const actor = await readActor()
  const run = createHash('md5').update('morning').digest('hex').replace(
    /^(........)(....)(....)(....)(............)$/u, '$1-$2-$3-$4-$5',
  )
  return <section className="sheet">
    <h1>로컬 시험 코스</h1>
    {actor ? <p><Link href={'/runs/' + run}>미션 목록</Link></p> : <p>시험 계정으로 세션을 연 뒤 코스를 시작하세요.</p>}
    <p><a href="/game-map/index.html">경안천 지도</a></p>
    {actor && <form method="post" action="/api/local-session/end">
      <button className="secondary" type="submit">시험 세션 종료</button>
    </form>}
  </section>
}
