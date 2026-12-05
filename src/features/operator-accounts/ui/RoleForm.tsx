'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { operatorRoles, operatorRoleLabel } from '@/shared/operator-roles'
import type { OperatorAccount } from '../contract'
import { EnrollmentCode } from './EnrollmentCode'

const errors: Record<string, string> = {
  ROLE_VERSION_CHANGED: '권한이 바뀌었습니다. 현재 권한을 다시 확인하세요.',
  LAST_SUPER_ADMIN: '마지막 최고관리자 권한은 철회할 수 없습니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한을 확인하세요.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

export function RoleForm({ account }: { account: OperatorAccount }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const input = new FormData(form)
    setBusy(true)
    setMessage('')
    setCode('')
    try {
      const response = await fetch('/api/admin/accounts/' + account.accountId + '/roles', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: input.get('role'), granted: input.get('action') === 'grant',
          version: account.version, reason: input.get('reason') }),
      })
      const result = await response.json()
      if (response.ok) {
        setMessage(result.outcome !== 'changed' ? '이미 이 권한 상태입니다.'
          : result.enrollmentCode ? '권한을 변경하고 인증 앱 등록 코드를 발급했습니다.' : '권한을 변경했습니다.')
        setCode(result.enrollmentCode ?? '')
        form.reset()
      } else {
        setMessage(errors[result.code] ?? '권한을 변경하지 못했습니다.')
      }
      if (response.ok || response.status === 409 || response.status === 403) router.refresh()
    } catch {
      setMessage('권한 변경 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={submit}>
    <label>역할<select name="role">{operatorRoles.map(role =>
      <option key={role} value={role}>{operatorRoleLabel[role]}</option>)}</select></label>
    <label>권한 변경<select name="action"><option value="grant">부여</option><option value="revoke">철회</option></select></label>
    <label>변경 사유<textarea name="reason" required maxLength={300} rows={2} /></label>
    <button type="submit" disabled={busy}>{busy ? '저장 확인 중' : '권한 변경'}</button>
    {message && <p role="status">{message}</p>}
    {code && <EnrollmentCode code={code} />}
  </form>
}
