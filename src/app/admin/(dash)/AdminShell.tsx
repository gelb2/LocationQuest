'use client'
// 정본: [브라우저 BFF와 응답](../../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
// Candidate's admin shell, with LocationQuest's colours: a 248px sidebar and a command bar at 768px and wider; on a phone a slim
// header with the menu button and a native <dialog> drawer (focus trap, Esc and focus return come with showModal()).
import { useCallback, useEffect, useRef, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react'
import { usePathname } from 'next/navigation'
import { SignOutForm } from '@/shared/ui/SignOutForm'
import { currentItem, SidebarNav, type NavGroup } from './SidebarNav'

const slideMs = 220

export function AdminShell({ username, roles, groups, children }: { username: string; roles: string; groups: NavGroup[]; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const title = currentItem(pathname, groups.flatMap(group => group.items))?.label ?? '대시보드'

  const openDrawer = useCallback(() => {
    const drawer = dialog.current
    if (!drawer || drawer.open) return
    drawer.showModal()
    requestAnimationFrame(() => drawer.setAttribute('data-open', 'true'))
  }, [])

  const closeDrawer = useCallback(() => {
    const drawer = dialog.current
    if (!drawer || !drawer.open) return
    drawer.removeAttribute('data-open')
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(() => drawer.open && drawer.close(), reduce ? 0 : slideMs)
  }, [])

  useEffect(() => { closeDrawer() }, [pathname, closeDrawer])

  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault()
    closeDrawer()
  }
  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialog.current) closeDrawer()
  }

  const brand = <a className="admin-brand" href="/admin">
    <span className="admin-brand-mark" aria-hidden="true">LQ</span>
    <span className="admin-brand-text">
      <span className="admin-brand-title">LocationQuest 운영</span>
      <span className="admin-brand-subtitle">운영자 전용 관리 사이트</span>
    </span>
  </a>
  const account = <div className="admin-account">
    <div className="admin-account-who">
      <p className="admin-account-label">접속 계정</p>
      <p className="admin-account-name">{username}</p>
      <p className="admin-account-roles">{roles}</p>
    </div>
    <SignOutForm action="/api/admin/session/end" label="로그아웃" className="admin-logout-button" />
  </div>

  return <div className="admin-shell">
    <a className="admin-skip" href="#admin-main">본문으로 이동</a>
    <aside className="admin-sidebar">
      {brand}
      <SidebarNav groups={groups} />
      {account}
    </aside>

    <div className="admin-workspace">
      <header className="admin-mobile-header">
        <button type="button" onClick={openDrawer} aria-label="메뉴 열기" aria-haspopup="dialog" className="admin-menu-button">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <div className="admin-mobile-title">
          <p>LocationQuest 운영</p>
          <p><strong>{title}</strong></p>
        </div>
      </header>

      <header className="admin-commandbar">
        <nav aria-label="현재 위치" className="admin-breadcrumb">
          <span>운영</span>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="m4.5 2.5 3 3.5-3 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <strong>{title}</strong>
        </nav>
        <a href="/" target="_blank" rel="noreferrer" className="admin-site-link">
          게임 화면 보기
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M5 3h6v6M11 3 4 10M3 5v6h6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </header>

      <dialog ref={dialog} className="admin-drawer" aria-label="운영 메뉴" onCancel={onCancel} onClick={onDialogClick}>
        <div className="admin-drawer-body">
          {brand}
          <SidebarNav groups={groups} onNavigate={closeDrawer} />
          {account}
        </div>
      </dialog>

      <main id="admin-main" className="admin-main">{children}</main>
    </div>
  </div>
}
