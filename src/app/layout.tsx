import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ConnectionNotice } from '@/shared/ui/ConnectionNotice'
import './styles.css'

export const metadata: Metadata = {
  title: 'LocationQuest',
  description: '실제 장소를 찾아가 표지판을 찍는 위치 미션 게임입니다.',
  manifest: '/manifest.webmanifest',
}

export const viewport: Viewport = { themeColor: '#172c31', viewportFit: 'cover' }

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ko">
    <body>
      <a className="skip" href="#main">본문으로 이동</a>
      <header className="top">
        <Link className="logo" href="/">LocationQuest</Link>
        <nav aria-label="주요 화면">
          <a href="/game-map/index.html?view=3d">지도</a>
          <Link href="/ranking">순위</Link>
          <Link href="/account">내 기록</Link>
        </nav>
      </header>
      <ConnectionNotice />
      <main id="main">{children}</main>
    </body>
  </html>
}
