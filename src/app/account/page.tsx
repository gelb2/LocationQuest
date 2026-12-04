import Link from 'next/link'
import { accountProfile } from '@/entities/account/web.server'
import { album } from '@/entities/quest/journey.server'
import { FoundPhoto } from '@/entities/quest/place-still'
import { questStateLabel } from '@/entities/quest/contract'
import { RecordCard } from '@/entities/quest/record'
import { claimedPoints, participantQuests, participantRecord } from '@/entities/quest/web.server'
import { AccountForm } from '@/features/anonymous-account'
import { readActor } from '@/shared/server/auth'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { InstallButton } from '@/shared/ui/InstallButton'
import { webSignInConfig } from '@/shared/server/web-session/config'

const snsNames: Record<string, string> = { google: 'Google', kakao: '카카오' }

export default async function Account({ searchParams }: { searchParams: Promise<{ sns?: string }> }) {
  const actor = await readActor()
  const [profile, points, record, quests, found] = actor ? await Promise.all([accountProfile(actor.accountId),
    claimedPoints(actor.accountId), participantRecord(actor.accountId), participantQuests(actor.accountId), album(actor.accountId)]) : [null, 0, undefined, [], []]
  const config = webSignInConfig()
  const { sns } = await searchParams
  const provider = config && (snsNames[config.snsType] ?? 'SNS')
  return <section className="sheet account">
    <h1>{profile?.nickname ?? (profile ? '내 기록' : '로그인')}</h1>
    {profile && <>
      {record && <RecordCard record={record} points={points} />}
      {found.length > 0 && <><h2>장소 도감</h2>
        <ul className="collection album">{found.map((item, index) => <li key={item.issueId}><Link href={'/quests/' + item.issueId}>
          <FoundPhoto place={item.place} photoId={index < 6 ? item.photoId : null} /><span>{item.place}</span>
        </Link></li>)}</ul></>}
      {quests.some(quest => quest.state !== 'approved') && <><h2>다른 미션</h2>
        <ul className="rows">{quests.filter(quest => quest.state !== 'approved').map(quest => <li key={quest.id}>
          <Link href={'/quests/' + quest.id}>{quest.place}</Link><span>{questStateLabel[quest.state]}</span>
        </li>)}</ul></>}
      {!quests.length && <ButtonLink href="/">첫 코스 고르기</ButtonLink>}
      <InstallButton />
      <p className="back"><Link href="/places/report">장소 제보</Link></p>
    </>}
    {profile && !profile.nickname && <>
      <h2>다른 기기에서 이어 하기</h2>
      <p>닉네임을 등록하면 다른 기기에서 이 기록을 열 수 있습니다. 순위에는 이 닉네임이 표시됩니다. 등록하지 않고 로그아웃하면 다시 열 수 없습니다.</p>
      <AccountForm mode="register" />
    </>}
    {profile && config && <>
      <h2>SNS 연동</h2>
      {profile.snsIds.length > 0 && <ul>{profile.snsIds.map(id => {
        const type = id.slice(0, id.indexOf(':'))
        return <li key={id}>{snsNames[type] ?? type}</li>
      })}</ul>}
      {sns === 'linked' && <p role="status">SNS를 연동했습니다.</p>}
      {sns === 'taken' && <p role="status">이미 다른 계정에 연동된 SNS입니다.</p>}
      <form method="post" action="/api/session/start?mode=link"><button className="secondary wide" type="submit">{provider} 연동</button></form>
    </>}
    {!profile && <>
      <AccountForm mode="login" next="/" />
      {config && <form method="post" action="/api/session/start"><button className="secondary wide" type="submit">{provider}로 로그인</button></form>}
    </>}
    {profile && !profile.nickname && <details><summary>다른 계정으로 로그인</summary>
      <p>로그인하면 이 기기에는 닉네임 계정이 열립니다. 등록하지 않은 지금 기록은 다시 열 수 없습니다.</p>
      <AccountForm mode="login" next="/" />
    </details>}
    {!profile?.nickname && <details><summary>비밀번호를 잊었습니다</summary><AccountForm mode="recover" next="/" /></details>}
    {profile && <form method="post" action="/api/session/end"><button className="secondary wide" type="submit">로그아웃</button></form>}
  </section>
}
