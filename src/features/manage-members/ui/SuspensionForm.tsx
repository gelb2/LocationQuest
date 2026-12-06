'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signInAgainIfNeeded } from '@/shared/ui/operator-sign-in'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { useSubmit } from '@/shared/ui/use-submit'
import { within } from '@/shared/ui/within'

const errors: Record<string, string> = {
  SUPER_ADMIN_REQUIRED: '최고관리자만 이용을 정지하거나 풉니다.',
  OPERATOR_ACCOUNT: '운영자 계정은 회원 관리에서 정지하지 않습니다.',
  INVALID_SUSPENSION: '사유를 300자 안에서 적으세요.',
  NOT_FOUND: '회원을 찾지 못했습니다.',
}

/** A super administrator suspends a member or lifts the suspension, with a reason that goes into the records. The result stays under it. */
export function SuspensionForm({ accountId, suspended }: { accountId: string; suspended: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const element = useRef<HTMLFormElement>(null)
  const label = suspended ? '정지 해제' : '이용 정지'
  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/members/' + accountId + '/suspension', {
        method: 'POST', signal: within(15), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suspended: !suspended, reason: data.get('reason') }),
      })
      if (response.ok) {
        setMessage(suspended ? '이용 정지를 풀었습니다.' : '이용을 정지했습니다. 이 회원의 로그인이 모두 끝났습니다.')
        element.current?.reset()
        router.refresh()
        return
      }
      const { code } = await answerOf(response)
      if (signInAgainIfNeeded(response.status, code)) return
      setMessage(response.status >= 500 ? serverError : errors[code ?? ''] ?? '처리하지 못했습니다. 화면을 새로고침해 상태를 확인하세요.')
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy(false)
    }
  })
  return <>
    <form ref={element} className="review-form operator-form" {...form}>
      <label>{suspended ? '해제 사유' : '정지 사유'}<textarea name="reason" required maxLength={300} rows={2} /></label>
      <button type="submit" className={suspended ? 'secondary' : undefined} disabled={busy}>{busy ? '저장 확인 중' : label}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </>
}
