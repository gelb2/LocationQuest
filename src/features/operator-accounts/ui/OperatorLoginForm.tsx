'use client'

import { useState } from 'react'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { useSubmit } from '@/shared/ui/use-submit'
import { within } from '@/shared/ui/within'

const errors: Record<string, string> = {
  LOGIN_FAILED: '아이디나 비밀번호가 맞지 않습니다.',
  LOGIN_LIMITED: '로그인 시도가 많아 5분 동안 막았습니다. 5분 뒤 다시 시도하거나 전에 로그인한 브라우저를 쓰세요.',
  TOO_MANY_REQUESTS: '로그인 시도가 너무 많습니다. 1시간 뒤 다시 시도하거나 전에 로그인한 브라우저를 쓰세요.',
}

/**
 * The operator site's sign-in: username and password, then the screen asked for. The first sign-in of an account without a password sets
 * it and opens the dashboard, which says so. A whole new page, so the place screens get their own camera and location.
 */
export function OperatorLoginForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/session', { method: 'POST', signal: within(20), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: data.get('username'), password: data.get('password') }) })
      if (response.ok) return location.assign((await response.json()).first ? '/admin?password=set' : next)
      setMessage(errors[(await answerOf(response)).code ?? ''] ?? (response.status >= 500 ? serverError : '로그인하지 못했습니다. 다시 시도하세요.'))
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy(false)
    }
  })
  return <form className="review-form operator-form" {...form}>
    <label>아이디<input name="username" required minLength={3} maxLength={32} autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
    <label>비밀번호<input name="password" type="password" required minLength={8} maxLength={100} autoComplete="current-password" /></label>
    <button type="submit" disabled={busy}>{busy ? '확인 중' : '로그인'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
