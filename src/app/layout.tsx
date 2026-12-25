import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { serviceProvider } from '@/shared/server/provider'
import { webOrigin } from '@/shared/server/web-session/origin'
import { IconSprite } from '@/shared/ui/Icon'
import { PublicFrame } from '@/shared/ui/PublicFrame'
import { fullGame } from '@/shared/service'
import { siteDescription as description } from '@/shared/ui/site'
import './styles.css'
import './service.css'

export const metadata: Metadata = {
  metadataBase: webOrigin() ? new URL(webOrigin()!) : undefined,
  title: { default: 'LocationQuest', template: '%s · LocationQuest' },
  description,
  icons: { icon: [{ url: '/favicon.ico', sizes: '32x32' }, { url: '/icon.svg', type: 'image/svg+xml' }], apple: '/apple-touch-icon.png' },
  openGraph: { title: 'LocationQuest', description, images: { url: '/share.jpg', width: 1200, height: 630, alt: 'LocationQuest. 실제 장소를 찾아가 사진을 찍으세요' }, siteName: 'LocationQuest', locale: 'ko_KR', type: 'website' },
  twitter: { card: 'summary_large_image' },
}

export const viewport: Viewport = { themeColor: '#172c31', viewportFit: 'cover' }

export default function Layout({ children }: { children: ReactNode }) {
  const full = fullGame()
  return <html lang="ko">
    <body>
      <IconSprite />
      {/* The participant site's header and footer. The operator site under /admin draws its own frame. */}
      <PublicFrame terms={!!serviceProvider()} full={full}>{children}</PublicFrame>
    </body>
  </html>
}
