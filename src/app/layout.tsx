import type { Metadata, Viewport } from 'next'
import Link from '@/shared/ui/Link'
import type { ReactNode } from 'react'
import { serviceProvider } from '@/shared/server/provider'
import { webOrigin } from '@/shared/server/web-session/origin'
import { ConnectionNotice } from '@/shared/ui/ConnectionNotice'
import { FailureReports } from '@/shared/ui/FailureReports'
import { IconSprite } from '@/shared/ui/Icon'
import { ManifestLink } from '@/shared/ui/ManifestLink'
import { SoundToggle } from '@/shared/ui/SoundToggle'
import './styles.css'

const description = '경기도 광주시의 실제 장소를 찾아가 사진을 찍는 위치 미션 게임입니다.'

export const metadata: Metadata = {
  metadataBase: webOrigin() ? new URL(webOrigin()!) : undefined,
  title: { default: 'LocationQuest', template: '%s · LocationQuest' },
  description,
  openGraph: { title: 'LocationQuest', description, images: '/share.jpg', siteName: 'LocationQuest', locale: 'ko_KR', type: 'website' },
}

export const viewport: Viewport = { themeColor: '#172c31', viewportFit: 'cover' }

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ko">
    <body>
      <IconSprite />
      <a className="skip" href="#main">본문으로 이동</a>
      <header className="top">
        <Link className="logo" href="/">LocationQuest</Link>
        <nav aria-label="주요 화면">
          <a href="/game-map/index.html?view=3d">지도</a>
          <Link href="/ranking">순위</Link>
          <Link href="/account">내 기록</Link>
          <SoundToggle />
        </nav>
      </header>
      <ConnectionNotice />
      <FailureReports />
      <ManifestLink />
      <main id="main">{children}</main>
      {serviceProvider() && <footer className="terms"><Link href="/privacy">개인정보 처리방침</Link><Link href="/location-terms">위치기반서비스 이용약관</Link></footer>}
    </body>
  </html>
}
