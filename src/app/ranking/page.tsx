import { connection } from 'next/server'
import { fullGame } from '@/shared/service'
import { notFound } from 'next/navigation'
import { Ranking } from '@/entities/quest/ranking'
import { personalCourses, questRanking } from '@/entities/quest/web.server'
import { readActor } from '@/shared/server/auth'
import { ButtonLink } from '@/shared/ui/ButtonLink'

export const metadata = { title: '순위', description: '누구나 참가하는 코스에서 찾은 장소 수가 많은 참가자 순위입니다.', robots: { index: false } }

export default async function RankingPage() {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  const actor = await readActor()
  const [entries = [], personal = []] = await Promise.all([questRanking(actor?.accountId ?? null), actor ? personalCourses(actor.accountId) : []])
  return <section className="sheet">
    <h1>순위</h1>
    <p className="facts">누구나 참가하는 코스에서 찾은 장소 수입니다. 같으면 먼저 찾은 사람이 앞입니다.{personal.length > 0 && ' AI로 만든 개인 코스에서 찾은 곳은 넣지 않습니다.'}</p>
    <Ranking entries={entries} />
    {!entries.some(entry => entry.me) && <ButtonLink href="/">코스 고르기</ButtonLink>}
  </section>
}
