'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

export function StartQuestButton({ runId }: { runId: string }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  async function begin() {
    key.current ??= crypto.randomUUID()
    setPending(true)
    setMessage('')
    try {
      const response = await fetch('/api/runs/' + runId + '/quests', {
        method: 'POST', headers: { 'Idempotency-Key': key.current },
      })
      if (response.status === 401) {
        setMessage('세션이 만료됐습니다. 시험 계정으로 다시 들어오세요.')
        return
      }
      if (!response.ok) throw new Error('Request failed')
      const result = await response.json()
      if (result.outcome === 'no_candidate') {
        setMessage('수행할 수 있는 미션이 없습니다.')
        return
      }
      router.push('/quests/' + result.quest.issueId)
    } catch {
      setMessage('시작 상태를 가져오지 못했습니다. 다시 시도하세요.')
    } finally {
      setPending(false)
    }
  }

  return <>
    <button type="button" disabled={pending} onClick={begin}>{pending ? '시작 확인 중' : '코스 시작'}</button>
    {message && <p role="status">{message}</p>}
  </>
}
