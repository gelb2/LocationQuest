'use client'
// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import type { ReactNode } from 'react'
import { cityMaps } from './city-maps'
import Link from './Link'
import { Say, TongueKeys, TongueProvider, useSay } from './Say'

/**
 * The participant site while the game is paused (src/shared/service.ts): the name, the two city maps and the participant's courses
 * up top; the legal pages and licenses below. No sign-in links: an account is made when an AI app connects.
 */
export function ServiceFrame({ terms, children }: { terms: boolean; children: ReactNode }) {
  return <TongueProvider><Frame terms={terms}>{children}</Frame></TongueProvider>
}

function Frame({ terms, children }: { terms: boolean; children: ReactNode }) {
  const say = useSay()
  return <div className="s-site">
    <a className="skip" href="#main"><Say text="본문으로 이동" /></a>
    <header className="s-top">
      <Link className="s-name" href="/">LocationQuest</Link>
      <nav aria-label={say('주요 화면')}>
        <a href={cityMaps.gwangju}><Say text="경기 광주시" /></a>
        <a href={cityMaps.seoul}><Say text="서울시" /></a>
        <Link href="/account"><Say text="내 코스" /></Link>
      </nav>
    </header>
    <main id="main" className="s-main">{children}</main>
    <footer className="s-foot">
      {terms && <><Link href="/privacy"><Say text="개인정보 처리방침" /></Link><Link href="/location-terms"><Say text="위치기반서비스 이용약관" /></Link></>}
      <Link href="/licenses"><Say text="라이선스" /></Link>
      <TongueKeys />
    </footer>
  </div>
}
