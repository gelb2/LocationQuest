// 정본: [최고관리자 계정](../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
import { redirect } from 'next/navigation'
import { OperatorLoginForm } from '@/features/operator-accounts'
import { readOperator } from '@/shared/server/auth'

export const metadata = { title: '운영 로그인' }

/** Where to go after the sign-in: an operator page of this site, never another site or the sign-in itself. */
function nextPath(value: unknown) {
  if (typeof value !== 'string' || !value.startsWith('/admin') || value.length > 4096 || /[^!-~]|[#\\]/u.test(value)) return '/admin'
  const origin = 'https://admin.invalid'
  const [path] = value.split('?', 1)
  const target = new URL(value, origin)
  if (target.origin !== origin || target.pathname !== path || !/^\/admin(?:\/[A-Za-z0-9._~-]+)*\/?$/u.test(path) ||
      /^\/admin\/login(?:\/|$)/u.test(path)) return '/admin'
  return value
}

/**
 * The operator site's own sign-in page, outside the shell like Candidate's: username and password, then the screen asked for. The
 * authenticator step is not asked for since 2026-12-06 (사용자 지시); its tables and routes stay for turning it back on.
 */
export default async function OperatorLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = nextPath((await searchParams).next)
  if ((await readOperator())?.operatorVerified) redirect(next)
  return <main className="admin-login">
    <section className="admin-login-card">
      <div className="admin-brand">
        <span className="admin-brand-mark" aria-hidden="true">LQ</span>
        <span className="admin-brand-text"><span className="admin-brand-title">LocationQuest 운영</span>
          <span className="admin-brand-subtitle">운영자 전용 관리 사이트</span></span>
      </div>
      <h1>운영 로그인</h1>
      <p>운영자 계정 전용입니다. 게임 닉네임으로는 로그인할 수 없습니다.</p>
      <OperatorLoginForm next={next} />
    </section>
  </main>
}
