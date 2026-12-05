import { Ranking } from '@/entities/quest/ranking'
import { questRanking } from '@/entities/quest/web.server'
import { readActor } from '@/shared/server/auth'
import { ButtonLink } from '@/shared/ui/ButtonLink'

export const metadata = { title: '순위', description: '누구나 참가하는 코스에서 찾은 장소 수가 많은 참가자 순위입니다.', robots: { index: false } }

export default async function RankingPage() {
  const actor = await readActor()
  const entries = await questRanking(actor?.accountId ?? null) ?? []
  return <section className="sheet">
    <h1>순위</h1>
    <p className="facts">누구나 참가하는 코스에서 찾은 장소 수입니다. 같으면 먼저 찾은 사람이 앞입니다.</p>
    <Ranking entries={entries} />
    {!entries.some(entry => entry.me) && <ButtonLink href="/">코스 고르기</ButtonLink>}
  </section>
}
