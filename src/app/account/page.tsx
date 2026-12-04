import Link from 'next/link'
import { accountProfile } from '@/entities/account/web.server'
import { AccountForm } from '@/features/anonymous-account'
import { readActor } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'

const snsNames: Record<string, string> = { google: 'Google', kakao: '카카오' }

export default async function Account({ searchParams }: { searchParams: Promise<{ sns?: string }> }) {
  const actor = await readActor()
  const profile = actor && await accountProfile(actor.accountId)
  const config = webSignInConfig()
  const { sns } = await searchParams
  const provider = config && (snsNames[config.snsType] ?? 'SNS')
  return <section className="sheet">
    <nav aria-label="홈"><Link href="/">홈</Link></nav>
    <h1>{profile?.nickname ?? (profile ? '익명 참가자' : '로그인')}</h1>
    {profile && !profile.nickname && <>
      <h2>닉네임 등록</h2>
      <p>다른 기기에서도 이 기록을 이어서 볼 수 있습니다.</p>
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
      <form method="post" action="/api/session/start?mode=link"><button type="submit">{provider} 연동</button></form>
    </>}
    {!profile?.nickname && <>
      {profile && <h2>다른 계정으로 로그인</h2>}
      {profile && <p>로그인하면 이 기기에는 닉네임 계정이 열립니다. 등록하지 않은 지금 기록은 다시 열 수 없습니다.</p>}
      <AccountForm mode="login" next="/" />
      {!profile && config && <form method="post" action="/api/session/start"><button className="secondary" type="submit">{provider}로 로그인</button></form>}
      <details><summary>비밀번호를 잊었습니다</summary><AccountForm mode="recover" next="/" /></details>
    </>}
    {profile && <form method="post" action="/api/session/end"><button className="secondary" type="submit">로그아웃</button></form>}
    {profile && !profile.nickname && <p>닉네임을 등록하지 않고 로그아웃하면 이 기록을 다시 열 수 없습니다.</p>}
  </section>
}
