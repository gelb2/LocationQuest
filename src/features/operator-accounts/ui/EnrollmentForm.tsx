'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmit } from '@/shared/ui/use-submit'
import type { OperatorAccount } from '../contract'

const errors: Record<string, string> = {
  ROLE_VERSION_CHANGED: '권한이 바뀌었습니다. 현재 권한을 다시 확인하세요.',
  OWN_AUTHENTICATOR: '본인의 인증 앱은 다른 최고관리자가 해제합니다.',
  NOT_ENROLLED: '아직 인증 앱을 등록하지 않은 계정입니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한을 확인하세요.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

/**
 * Removes another operator's authenticator with a reason. They register a new one after the password at their next sign-in.
 * The form shows only while an authenticator is registered; the result stays under it after the page reads the account again.
 */
export function EnrollmentForm({ account }: { account: OperatorAccount }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const element = useRef<HTMLFormElement>(null)

  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/accounts/' + account.accountId + '/enrollment', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: account.version, reason: data.get('reason') }),
      })
      const result = await response.json()
      if (response.ok) {
        setMessage('인증 앱 등록을 해제하고 이 계정의 로그인을 모두 끝냈습니다. 다음 로그인에서 비밀번호를 넣은 뒤 새 인증 앱을 등록합니다.')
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

  return <>
    {account.enrolled && <form ref={element} className="review-form operator-form" {...form}>
      <label>해제 사유<textarea name="reason" required maxLength={300} rows={2} /></label>
      <button type="submit" disabled={busy}>{busy ? '저장 확인 중' : '인증 앱 등록 해제'}</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </>
}
