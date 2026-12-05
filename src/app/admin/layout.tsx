import Link from '@/shared/ui/Link'
import type { ReactNode } from 'react'
import { readActor, readOperatorRoles } from '@/shared/server/auth'
import type { OperatorRole } from '@/shared/operator-roles'

export const metadata = { title: '운영', robots: { index: false, follow: false } }

const sections: { path: string; name: string; roles: OperatorRole[] }[] = [
  { path: '/admin/submissions', name: '사진 심사', roles: ['quest_reviewer'] },
  { path: '/admin/places', name: '장소', roles: ['place_admin'] },
  { path: '/admin/places/checks', name: '현장 확인', roles: ['place_admin'] },
  { path: '/admin/outcomes', name: '현장 결과', roles: ['place_admin'] },
  { path: '/admin/failures', name: '현장 오류', roles: ['place_admin'] },
  { path: '/admin/sources', name: '원천 자료', roles: ['place_admin', 'quest_editor'] },
  { path: '/admin/quests', name: '코스', roles: ['quest_editor', 'quest_publisher'] },
  { path: '/admin/programs', name: '참가자', roles: ['quest_publisher', 'super_admin'] },
  { path: '/admin/accounts', name: '권한', roles: ['super_admin'] },
  { path: '/admin/settings', name: '운영 스위치', roles: ['super_admin'] },
  { path: '/admin/audit', name: '기록', roles: ['super_admin'] },
  { path: '/admin/jobs', name: '예약 작업', roles: ['quest_reviewer', 'super_admin'] },
  { path: '/admin/reports', name: '보고서', roles: ['quest_publisher', 'super_admin'] },
  { path: '/admin/system', name: '운영 점검', roles: ['super_admin'] },
]

export default async function OperatorLayout({ children }: { children: ReactNode }) {
  const actor = await readActor()
  const roles = actor?.operatorVerified ? await readOperatorRoles(actor.accountId) : []
  const open = sections.filter(section => section.roles.some(role => roles.includes(role)))
  return <>
    {open.length > 0 && <nav className="operator-nav" aria-label="운영 화면">
      <Link href="/admin">운영</Link>{open.map(section => section.path.startsWith('/admin/places') ? <a key={section.path} href={section.path}>{section.name}</a>
        : <Link key={section.path} href={section.path}>{section.name}</Link>)}
    </nav>}
    {children}
  </>
}
