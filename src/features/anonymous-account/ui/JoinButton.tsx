'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { sessionRequest } from './session-request'

export function JoinButton({ programId, runId }: { programId: string; runId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return <>
    <button type="button" className="wide" disabled={busy} onClick={async () => {
      setBusy(true)
      setMessage('')
      try {
        await sessionRequest('/api/programs/' + programId + '/join')
        router.push('/runs/' + runId)
        router.refresh()
      } catch (error) {
        setMessage((error as Error).message)
        setBusy(false)
      }
    }}>{busy ? '여는 중' : '참가하기'}</button>
    {message && <p role="status">{message}</p>}
  </>
}
