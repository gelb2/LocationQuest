// 정본: [브라우저 BFF와 응답](../../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답) · [최고관리자 계정](../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// The guard and the shell. Without a live operator sign-in (12 hours, username and password) it sends to /admin/login?next=<page>.
// Each page and API checks the role again; the database functions check it a third time.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { operatorRoleLabel, type OperatorRole } from '@/shared/operator-roles'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { AdminShell } from './AdminShell'
import type { NavGroup, NavIconName } from './SidebarNav'

type Item = { href: string; label: string; icon: NavIconName; roles: OperatorRole[] | 'all'; exact?: boolean }

/** Menus grouped like Candidate's: 업무 (today's work), 콘텐츠 (what participants see), 운영 (running the service). */
const menu: { label: string; items: Item[] }[] = [
  { label: '업무', items: [
    { href: '/admin', label: '대시보드', icon: 'home', roles: 'all', exact: true },
    { href: '/admin/submissions', label: '사진 심사', icon: 'photo', roles: ['quest_reviewer'] },
    { href: '/admin/place-submissions', label: '제보 심사', icon: 'inbox', roles: ['place_admin'] },
    { href: '/admin/places/checks', label: '현장 확인', icon: 'pin', roles: ['place_admin'] },
  ] },
  { label: '콘텐츠', items: [
    { href: '/admin/places', label: '장소', icon: 'map', roles: ['place_admin'] },
    { href: '/admin/buildings', label: '건물', icon: 'map', roles: ['place_admin'] },
    { href: '/admin/sources', label: '원천 자료·판본', icon: 'document', roles: ['place_admin', 'quest_editor'] },
    { href: '/admin/places/checks/differences', label: '원천 차이', icon: 'changes', roles: ['place_admin'] },
    { href: '/admin/quests', label: '코스·퀘스트 초안', icon: 'edit', roles: ['quest_editor', 'quest_publisher'] },
    { href: '/admin/programs', label: '프로그램과 참가자', icon: 'people', roles: ['quest_publisher', 'super_admin'] },
    { href: '/admin/tours', label: '서울 관광코스', icon: 'pin', roles: ['super_admin'] },
    { href: '/admin/sights', label: '행사와 명소', icon: 'map', roles: ['super_admin'] },
    { href: '/admin/argos-course', label: '게임모드 코스', icon: 'pulse', roles: ['super_admin'] },
    { href: '/admin/argos-copy', label: '아르고스 문구', icon: 'chat', roles: ['super_admin'] },
    { href: '/admin/connect', label: 'AI 연결', icon: 'link', roles: ['quest_editor', 'quest_publisher'] },
  ] },
  { label: '운영', items: [
    { href: '/admin/visits', label: '방문 통계', icon: 'chart', roles: ['super_admin'] },
    { href: '/admin/members', label: '회원 관리', icon: 'member', roles: ['super_admin', 'quest_publisher', 'quest_reviewer'] },
    { href: '/admin/ai-usage', label: 'AI 사용 기록', icon: 'chat', roles: ['super_admin'] },
    { href: '/admin/outcomes', label: '현장 결과', icon: 'pulse', roles: ['place_admin'] },
    { href: '/admin/failures', label: '현장 오류', icon: 'alert', roles: ['place_admin'] },
    { href: '/admin/reports', label: '보고서', icon: 'report', roles: ['quest_publisher', 'super_admin'] },
    { href: '/admin/jobs', label: '예약 작업', icon: 'clock', roles: ['quest_reviewer', 'super_admin'] },
    { href: '/admin/audit', label: '변경·접속 기록', icon: 'history', roles: ['super_admin'] },
    { href: '/admin/accounts', label: '계정·권한', icon: 'lock', roles: ['super_admin'] },
    { href: '/admin/settings', label: '설정', icon: 'settings', roles: ['super_admin'] },
    { href: '/admin/system', label: '운영 점검', icon: 'info', roles: ['super_admin'] },
  ] },
]

export default async function AdminDashLayout({ children }: { children: ReactNode }) {
  const operator = await readOperator()
  if (!operator?.operatorVerified) {
    const page = (await headers()).get('x-operator-return')
    redirect('/admin/login' + (page && page !== '/admin' ? '?next=' + encodeURIComponent(page) : ''))
  }
  const roles = await readOperatorRoles(operator.accountId)
  const groups: NavGroup[] = menu.map(group => ({ label: group.label, items: group.items
    .filter(item => item.roles === 'all' || item.roles.some(role => roles.includes(role)))
    .map(({ href, label, icon, exact }) => ({ href, label, icon, exact: !!exact })) }))
    .filter(group => group.items.length > 0)
  return <AdminShell username={operator.username ?? '시험 계정'} roles={roles.map(role => operatorRoleLabel[role]).join(' · ') || '역할 없음'} groups={groups}>
    {children}
  </AdminShell>
}
