'use client'
import { useState } from 'react'
import { requestProblem, serverError } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'

/** Connect or refuse. Either way the AI app gets its answer at the address it registered. */
export function ConnectAnswer({ query }: { query: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function answer(allow: boolean) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/oauth/consent', { method: 'POST', signal: within(15), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, allow }) })
      const result = await response.json().catch(() => ({})) as { redirect?: string; code?: string }
      if (!response.ok || !result.redirect) throw Object.assign(new Error(), { status: response.status, code: result.code })
      setMessage('AI 앱으로 돌아갑니다.')
      window.location.assign(result.redirect)
    } catch (error) {
      const { status, code } = error as { status?: number; code?: string }
      // The operator resource needs the authenticator app's code of the last 30 minutes and an editorial role.
      setMessage(status === 401 ? '로그인이 끝났습니다. 다시 로그인한 뒤 연결하세요.'
        : code === 'OPERATOR_AUTH_REQUIRED' ? '운영 화면에서 인증 앱 코드를 확인한 뒤 30분 안에 연결하세요.'
        : code === 'QUEST_OPERATOR_REQUIRED' ? '코스 편집 역할이 있고 인증 앱을 등록한 계정만 운영 연결을 합니다.'
        : status ? (status >= 500 ? serverError : '연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요.') : requestProblem(error))
      setBusy(false)
    }
  }

  return <div className="connect-answer">
    <button type="button" className="wide" disabled={busy} onClick={() => answer(true)}>연결하기</button>
    <button type="button" className="secondary wide" disabled={busy} onClick={() => answer(false)}>거절</button>
    {message && <p role="status">{message}</p>}
  </div>
}
