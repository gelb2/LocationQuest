'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmit } from '@/shared/ui/use-submit'
import type { OperatorAccount } from '../contract'
import { EnrollmentCode } from './EnrollmentCode'

const errors: Record<string, string> = {
  ROLE_VERSION_CHANGED: '권한이 바뀌었습니다. 현재 권한을 다시 확인하세요.',
  OWN_AUTHENTICATOR: '본인의 인증 앱은 다른 최고관리자가 해제합니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한을 확인하세요.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

/** Removes the operator's authenticator, or replaces an unused enrollment code, with a reason. */
export function EnrollmentForm({ account }: { account: OperatorAccount }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')
  const element = useRef<HTMLFormElement>(null)

  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    setCode('')
    try {
      const response = await fetch('/api/admin/accounts/' + account.accountId + '/enrollment', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: account.version, reason: data.get('reason') }),
      })
      const result = await response.json()
      if (response.ok) {
        setMessage(result.outcome === 'reset' ? '인증 앱 등록을 해제했습니다. 다음 운영 로그인에서 이 코드로 다시 등록합니다.'
          : '새 등록 코드를 발급했습니다. 이전 코드는 쓸 수 없습니다.')
        setCode(result.enrollmentCode)
        element.current?.reset()
      } else {
        setMessage(errors[result.code] ?? '처리하지 못했습니다. 다시 시도하세요.')
      }
      if (response.ok || response.status === 409 || response.status === 403) router.refresh()
    } catch {
      setMessage('결과를 확인하지 못했습니다. 화면을 새로고침해 인증 앱 상태를 확인하세요.')
    } finally {
      setBusy(false)
    }
  })

  return <form ref={element} className="review-form operator-form" {...form}>
    <label>{account.enrolled ? '해제 사유' : '발급 사유'}<textarea name="reason" required maxLength={300} rows={2} /></label>
    <button type="submit" disabled={busy}>{busy ? '저장 확인 중' : account.enrolled ? '인증 앱 등록 해제' : '등록 코드 발급'}</button>
    {message && <p role="status">{message}</p>}
    {code && <EnrollmentCode code={code} />}
  </form>
}
