'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { sessionRequest } from './session-request'

export function JoinButton({ programId, runId, name, secondary }: {
  programId: string; runId: string; name?: string; secondary?: boolean
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  return <>
    <button type="button" className={secondary ? 'secondary' : undefined} disabled={busy} aria-label={name && name + ' 참가하기'} onClick={async () => {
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
