// 정본: [최고관리자 계정](../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
import { redirect } from 'next/navigation'
import { OperatorCodeForm, OperatorLoginForm } from '@/features/operator-accounts'
import { readOperator } from '@/shared/server/auth'
import { SignOutForm } from '@/shared/ui/SignOutForm'

export const metadata = { title: '운영 로그인' }

/** Where to go after the sign-in: an operator page of this site, never another site or the sign-in itself. */
function nextPath(value: unknown) {
  return typeof value === 'string' && /^\/admin(?:[/?][A-Za-z0-9\-._~%!$&'()*+,;=:@/?]{0,1800})?$/u.test(value) &&
    !/^\/admin\/login(?:[/?]|$)/u.test(value) && !value.includes('//') ? value : '/admin'
}

/**
 * The operator site's own sign-in page, outside the shell like Candidate's: username and password, then the authenticator, registered here
 * the first time and its 6-digit code every time after.
 */
export default async function OperatorLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = nextPath((await searchParams).next)
  const operator = await readOperator()
  if (operator?.operatorVerified) redirect(next)
  return <main className="admin-login">
    <section className="admin-login-card">
      <div className="admin-brand">
        <span className="admin-brand-mark" aria-hidden="true">LQ</span>
        <span className="admin-brand-text"><span className="admin-brand-title">LocationQuest 운영</span>
          <span className="admin-brand-subtitle">운영자 전용 관리 사이트</span></span>
      </div>
      <h1>운영 로그인</h1>
      {!operator ? <>
        <p>운영자 계정 전용입니다. 게임 닉네임으로는 로그인할 수 없습니다.</p>
        <OperatorLoginForm />
      </> : <>
        <p><strong>{operator.username}</strong>{operator.enrolled ? ' · 인증 앱의 6자리 코드를 넣으세요. 넣은 뒤 30분 동안 운영 화면이 열립니다.'
          : ' · 처음 로그인했습니다. 인증 앱을 등록하세요.'}</p>
        <OperatorCodeForm enrolled={!!operator.enrolled} username={operator.username ?? ''} next={next} />
        <SignOutForm action="/api/admin/session/end" label="다른 아이디로 로그인" className="secondary" />
      </>}
    </section>
  </main>
}
