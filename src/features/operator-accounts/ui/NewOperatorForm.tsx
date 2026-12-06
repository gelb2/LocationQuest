'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { operatorRoles, operatorRoleLabel } from '@/shared/operator-roles'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { useSubmit } from '@/shared/ui/use-submit'
import { within } from '@/shared/ui/within'

const errors: Record<string, string> = {
  INVALID_USERNAME: '아이디는 영문 소문자로 시작하는 3~32자이고 영문 소문자, 숫자, 점(.), 밑줄(_), 붙임표(-)만 씁니다.',
  INVALID_ROLES: '역할을 하나 이상 고르세요.',
  INVALID_PASSWORD: '비밀번호는 8~100자로 정하세요.',
  PASSWORD_MISMATCH: '두 비밀번호가 다릅니다. 다시 입력하세요.',
  USERNAME_TAKEN: '이미 있는 아이디입니다. 다른 아이디를 정하세요.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한을 확인하세요.',
  OPERATOR_AUTH_REQUIRED: '인증 앱 확인이 끝났습니다. 다시 로그인하세요.',
}

/** A super administrator makes an operator account. The operator types the first password on this screen themselves. */
export function NewOperatorForm() {
  const router = useRouter()
  const element = useRef<HTMLFormElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/accounts', { method: 'POST', signal: within(20), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: data.get('username'), roles: data.getAll('roles'), password: data.get('password'),
          passwordAgain: data.get('passwordAgain'), reason: data.get('reason') }) })
      if (response.ok) {
        const { username } = await response.json() as { username: string }
        element.current?.reset()
        setMessage(`${username} 계정을 만들었습니다. 운영자가 /admin/login에서 로그인하면 인증 앱을 등록합니다.`)
        router.push('/admin/accounts?account=' + encodeURIComponent(username))
        router.refresh()
        return
      }
      setMessage(errors[(await answerOf(response)).code ?? ''] ?? (response.status >= 500 ? serverError : '계정을 만들지 못했습니다. 다시 시도하세요.'))
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy(false)
    }
  })
  return <form ref={element} className="review-form operator-form" {...form}>
    <label>아이디<input name="username" required minLength={3} maxLength={32} pattern="[a-z][a-z0-9_.\-]{2,31}" autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
    <fieldset className="operator-roles">
      <legend>역할</legend>
      {operatorRoles.map(role => <label key={role} className="check"><input type="checkbox" name="roles" value={role} />{operatorRoleLabel[role]}</label>)}
    </fieldset>
    <p>첫 비밀번호는 운영자 본인이 이 자리에서 입력합니다. 저장한 뒤에는 아무도 볼 수 없습니다. 잊으면 DB 소유자가 비밀번호 명령으로 다시 정합니다.</p>
    <label>첫 비밀번호<input name="password" type="password" required minLength={8} maxLength={100} autoComplete="new-password" /></label>
    <label>첫 비밀번호 확인<input name="passwordAgain" type="password" required minLength={8} maxLength={100} autoComplete="new-password" /></label>
    <label>만드는 사유<textarea name="reason" required maxLength={300} rows={2} /></label>
    <button type="submit" disabled={busy}>{busy ? '저장 확인 중' : '운영자 계정 만들기'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
