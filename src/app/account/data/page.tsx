import Link from '@/shared/ui/Link'
import { redirect } from 'next/navigation'
import { CloseAccount, LocationSetting } from '@/features/own-data'
import { ownData } from '@/features/own-data/web.server'
import { readActor } from '@/shared/server/auth'
import { serviceProvider } from '@/shared/server/provider'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { fullGame } from '@/shared/service'
import { LineIcon } from '@/shared/ui/LineIcon'

export const metadata = { title: '저장된 내 정보', robots: { index: false } }

export default async function OwnData() {
  const actor = await readActor()
  if (!actor) redirect('/account')
  const data = await ownData(actor.accountId)
  const rows = [
    ['참가한 날', formatQuestTime(data.createdAt.toISOString())],
    ['닉네임', data.nickname ?? '없음'],
    ['연동한 SNS', data.sns + '개'],
    ['받은 미션', data.missions + '개'],
    ['보관 중인 사진', data.photos + '장'],
    ['장소 제보', data.reports + '건'],
  ]
  // The paused site draws the same facts in its own style (src/app/service.css).
  if (!fullGame()) return <div className="s-page s-data">
    <p className="s-back"><Link href="/account"><LineIcon name="back" />내 코스</Link></p>
    <h1>저장된 내 정보</h1>
    <dl className="s-pairs">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <h2>위치를 확인한 기록 {data.checks.length}건</h2>
    {data.checks.length > 0 && <ul className="s-rows s-plain">{data.checks.map(check => <li key={check.at}><span>{check.place}</span>
      <span className="s-area">{formatQuestTime(check.at)}{check.meters === null ? '' : ` · ${check.meters}m`}</span></li>)}</ul>}
    {serviceProvider() && <>
      {data.agreed && data.answeredAt && <p>{formatQuestTime(data.answeredAt.toISOString())}에 동의했습니다.</p>}
      <LocationSetting agreed={!!data.agreed} />
    </>}
    <h2>계정 지우기</h2>
    <CloseAccount nickname={!!data.nickname} />
  </div>
  return <section className="sheet account">
    <h1>저장된 내 정보</h1>
    <ul className="rows">{rows.map(([name, value]) => <li key={name}>{name}<span>{value}</span></li>)}</ul>
    <p className="back"><Link href="/account">내 기록에서 미션과 사진 보기</Link></p>
    <h2>위치를 확인한 기록 {data.checks.length}건</h2>
    {data.checks.length > 0 && <details><summary>시각과 장소 보기</summary>
      <ul className="rows">{data.checks.map(check => <li key={check.at}>{check.place}
        <span>{formatQuestTime(check.at)}{check.meters === null ? '' : ` · ${check.meters}m`}</span></li>)}</ul>
    </details>}
    {serviceProvider() && <>
      {data.agreed && data.answeredAt && <p>{formatQuestTime(data.answeredAt.toISOString())}에 동의했습니다.</p>}
      <LocationSetting agreed={!!data.agreed} />
    </>}
    <h2>계정 지우기</h2>
    <CloseAccount nickname={!!data.nickname} />
  </section>
}
