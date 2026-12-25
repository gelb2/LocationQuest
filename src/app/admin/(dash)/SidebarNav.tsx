'use client'
// 정본: [브라우저 BFF와 응답](../../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import Link from '@/shared/ui/Link'

export type NavIconName = 'home' | 'photo' | 'inbox' | 'pin' | 'map' | 'document' | 'changes' | 'edit' | 'people' | 'link' | 'pulse' | 'alert'
  | 'report' | 'clock' | 'history' | 'lock' | 'settings' | 'info' | 'member' | 'chat' | 'chart'
export type NavItem = { href: string; label: string; icon: NavIconName; exact: boolean }
export type NavGroup = { label: string; items: NavItem[] }

/** The menu item of the page: the longest path that contains it (현장 확인 under 장소, 원천 차이 under 현장 확인). */
export function currentItem(pathname: string, items: NavItem[]) {
  const matching = items.filter(item => item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + '/'))
  return matching.length ? matching.reduce((a, b) => b.href.length > a.href.length ? b : a) : undefined
}

/** The place screens ask for location and the camera, which the first document's policy decides, so they open as a new document. */
const newDocument = (href: string) => href.startsWith('/admin/places')

function NavIcon({ name }: { name: NavIconName }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const paths: Record<NavIconName, ReactNode> = {
    home: <><path d="M3 7.2 9 2l6 5.2V16H3Z" {...common} /><path d="M7 16v-5h4v5" {...common} /></>,
    photo: <><rect x="2.5" y="4.5" width="13" height="10" rx="1.5" {...common} /><circle cx="9" cy="9.5" r="2.5" {...common} /><path d="M6.5 4.5 7.5 3h3l1 1.5" {...common} /></>,
    inbox: <><path d="M2.5 4.5h13v10h-13z" {...common} /><path d="M2.5 10h3l1.4 2h4.2l1.4-2h3" {...common} /></>,
    pin: <><path d="M9 16s5-4.6 5-8.5a5 5 0 0 0-10 0C4 11.4 9 16 9 16Z" {...common} /><circle cx="9" cy="7.5" r="1.8" {...common} /></>,
    map: <><path d="m2.5 4.5 4-2 5 2 4-2v11l-4 2-5-2-4 2Z" {...common} /><path d="M6.5 2.5v11M11.5 4.5v11" {...common} /></>,
    document: <><path d="M4 2h7l3 3v11H4z" {...common} /><path d="M11 2v4h3M7 9h4M7 12h4" {...common} /></>,
    changes: <><path d="M3 6h10l-3-3M15 12H5l3 3" {...common} /></>,
    edit: <><path d="m4 13 1-4 7-7 3 3-7 7z" {...common} /><path d="m10.5 3.5 3 3M3 16h12" {...common} /></>,
    people: <><circle cx="6.5" cy="6" r="2.5" {...common} /><path d="M2 15c.5-2.8 2.2-4.2 4.5-4.2S10.5 12.2 11 15" {...common} /><path d="M12 3.6a2.5 2.5 0 0 1 0 4.8M13.5 10.9c1.4.5 2.2 1.9 2.5 4.1" {...common} /></>,
    link: <><path d="m7.2 10.8-1 1a3 3 0 0 1-4.2-4.2l2-2a3 3 0 0 1 4.2 0" {...common} /><path d="m10.8 7.2 1-1A3 3 0 0 1 16 10.4l-2 2a3 3 0 0 1-4.2 0M6.5 11.5l5-5" {...common} /></>,
    pulse: <path d="M2 10h3l2-5 3 9 2-4h4" {...common} />,
    alert: <><path d="M9 2.5 16 15H2Z" {...common} /><path d="M9 7v3.5M9 12.8h.01" {...common} /></>,
    report: <><path d="M3 2.5h12v13H3z" {...common} /><path d="M6 6h6M6 9h6M6 12h4" {...common} /></>,
    clock: <><circle cx="9" cy="9" r="6.5" {...common} /><path d="M9 5.5V9l2.5 1.5" {...common} /></>,
    history: <><path d="M3 5V2M3 5h3" {...common} /><path d="M3.7 5A6.5 6.5 0 1 1 3 11" {...common} /><path d="M9 5.5V9l2.5 1.5" {...common} /></>,
    member: <><circle cx="9" cy="6" r="3" {...common} /><path d="M3 16c.6-3.2 2.8-5 6-5s5.4 1.8 6 5" {...common} /></>,
    chat: <><path d="M4.5 3h9A1.5 1.5 0 0 1 15 4.5v6a1.5 1.5 0 0 1-1.5 1.5H8l-3.5 3V12A1.5 1.5 0 0 1 3 10.5v-6A1.5 1.5 0 0 1 4.5 3z" {...common} /><path d="M6 6.5h6M6 9h4" {...common} /></>,
    chart: <path d="M3 2.5v13h12.5M6.5 12.5V9M10 12.5V5.5M13.5 12.5V7.5" {...common} />,
    lock: <><rect x="3.5" y="7" width="11" height="9" rx="2" {...common} /><path d="M6 7V5a3 3 0 0 1 6 0v2M9 10v3" {...common} /></>,
    settings: <><circle cx="9" cy="9" r="2.5" {...common} /><path d="M9 2.5v2M9 13.5v2M2.5 9h2M13.5 9h2M4.4 4.4l1.4 1.4M12.2 12.2l1.4 1.4M13.6 4.4l-1.4 1.4M5.8 12.2l-1.4 1.4" {...common} /></>,
    info: <><circle cx="9" cy="9" r="7" {...common} /><path d="M9 8v4M9 5.5h.01" {...common} /></>,
  }
  return <svg className="admin-nav-icon" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">{paths[name]}</svg>
}

/** The menu: group labels, each item with its icon, and the current page marked. `onNavigate` closes the phone drawer. */
export function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname()
  const current = currentItem(pathname, groups.flatMap(group => group.items))
  return <nav aria-label="운영 메뉴" className="admin-navigation">
    {groups.map((group, index) => <div key={group.label}>
      <p className={'admin-nav-group-label' + (index ? ' admin-nav-group-label-spaced' : '')}>{group.label}</p>
      <div className="admin-nav-group">{group.items.map(item => {
        const active = current?.href === item.href
        const props = { onClick: onNavigate, className: 'admin-nav-link', 'aria-current': active ? 'page' as const : undefined, 'data-active': active ? 'true' : undefined }
        const body = <><NavIcon name={item.icon} /><span>{item.label}</span></>
        return newDocument(item.href) ? <a key={item.href} href={item.href} {...props}>{body}</a> : <Link key={item.href} href={item.href} {...props}>{body}</Link>
      })}</div>
    </div>)}
  </nav>
}
