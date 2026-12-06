// 정본: [브라우저 BFF와 응답](../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
// The operator site's root, apart from the participant site: PublicFrame draws no participant header, notices or footer under /admin.
// The shell with the menu is the (dash) group's layout; /admin/login sits outside it and draws without the shell.
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './admin-shell.css'

export const metadata: Metadata = {
  title: { default: '운영', template: '%s · LocationQuest 운영' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="admin-root">{children}</div>
}
