'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestProblem } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'

type Connection = { id: string; client: string; since: string }

/** The AI apps this operator connected to save course drafts. A connection ends by itself 12 hours after it was approved. */
export function OperatorConnections({ connections }: { connections: Connection[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')

  async function end(item: Connection) {
    setBusy(item.id)
    setMessage('')
    try {
      const response = await fetch('/api/admin/ai-connections?id=' + item.id, { method: 'DELETE', signal: within(15) })
      setMessage(response.ok ? item.client + ' 연결을 끊었습니다.' : '연결을 끊지 못했습니다. 다시 누르세요.')
      if (response.ok) router.refresh()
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
