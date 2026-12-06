'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signInAgainIfNeeded } from '@/shared/ui/operator-sign-in'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'

type Connection = { id: string; client: string; since: string }

/**
 * The AI apps this operator connected to save course drafts. A connection ends by itself 12 hours after it was approved. When the
 * authenticator code is older than 30 minutes, ending one opens the sign-in, which comes back here after the code.
 */
export function OperatorConnections({ connections }: { connections: Connection[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')

  async function end(item: Connection) {
    setBusy(item.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/ai-connections?id=' + item.id, { method: 'DELETE', signal: within(15) })
      if (response.ok) {
        setMessage(item.client + ' 연결을 끊었습니다.')
        router.refresh()
        return
      }
      const { code } = await answerOf(response)
      if (signInAgainIfNeeded(response.status, code)) return
      setMessage(response.status >= 500 ? serverError : code === 'QUEST_OPERATOR_REQUIRED' ? '퀘스트 편집자나 게시자 역할이 있어야 연결을 끊습니다.'
        : '연결을 끊지 못했습니다. 화면을 새로고침해 연결 목록을 확인하세요.')
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy('')
    }
  }

  return <>
    {connections.length ? <ul className="operator-list">{connections.map(item => <li key={item.id} className="operator-actions">
      <div><strong>{item.client}</strong> · {item.since} 연결</div>
      <button type="button" className="secondary" disabled={!!busy} onClick={() => end(item)}>{busy === item.id ? '끊는 중' : '끊기'}</button>
    </li>)}</ul> : <p>연결한 AI 앱이 없습니다.</p>}
    {message && <p role="status">{message}</p>}
  </>
}
