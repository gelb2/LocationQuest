import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import './styles.css'

export const metadata: Metadata = {
  title: 'LocationQuest',
  description: '장소에 도착해 미션을 수행합니다.',
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ko">
    <body>
      <header className="top"><Link href="/">LocationQuest</Link></header>
      <main>{children}</main>
    </body>
  </html>
}
