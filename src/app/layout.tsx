import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { shareMetadata } from '@/shared/server/share-card.mjs'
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
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/apple-touch-icon.png' },
  openGraph: shareMetadata('en', false).openGraph,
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
