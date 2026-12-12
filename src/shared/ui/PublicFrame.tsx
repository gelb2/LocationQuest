'use client'
// 정본: [브라우저 BFF와 응답](../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { ConnectionNotice } from './ConnectionNotice'
import { FailureReports } from './FailureReports'
import Link from './Link'
import { AccountLinks } from './AccountLinks'
import { ManifestLink } from './ManifestLink'
import { RecoveryNotice } from './RecoveryNotice'
import { ServiceFrame } from './ServiceFrame'
import { SoundToggle } from './SoundToggle'

export const isOperatorSite = (path: string | null) => /^\/admin(?:\/|$)/u.test(path ?? '')

/**
 * The participant site's frame: header, notices and footer. The operator site under /admin is a separate site with its own frame
 * (src/app/admin/layout.tsx); the header is drawn here rather than passed in, so nothing of it reaches an operator page.
 * The footer links the licenses of the map data and software on every page, and the legal pages once they are published (`terms`).
 */
export function PublicFrame({ terms, full, children }: { terms: boolean; full: boolean; children: ReactNode }) {
  const pathname = usePathname()
  if (pathname === '/access' || isOperatorSite(pathname)) return children
  // While the game is paused the site has its own frame (src/shared/service.ts).
  if (!full) return <ServiceFrame terms={terms}>{children}</ServiceFrame>
  return <>
    <a className="skip" href="#main">본문으로 이동</a>
    <header className="top">
      <Link className="logo" href="/">LocationQuest</Link>
      <nav aria-label="주요 화면">
        <a href="/game-map/index.html?view=3d">지도</a>
        <Link href="/ranking">순위</Link>
        <Link href="/account">내 기록</Link>
        <SoundToggle />
      </nav>
      <AccountLinks />
    </header>
    <ConnectionNotice />
    <RecoveryNotice />
    <FailureReports />
    <ManifestLink />
    <main id="main">{children}</main>
    <footer className="terms">
      {terms && <><Link href="/privacy">개인정보 처리방침</Link><Link href="/location-terms">위치기반서비스 이용약관</Link></>}
      <Link href="/licenses">라이선스</Link>
    </footer>
  </>
}
