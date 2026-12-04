'use client'

import { useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { sessionRequest } from './session-request'

/** The account stays in the browser where it was made, so this has to be known before joining. */
function cameraBlocked() {
  if (/KAKAOTALK/iu.test(navigator.userAgent) && /Android/iu.test(navigator.userAgent)) return '카카오톡에서는 카메라가 열리지 않을 수 있습니다. 오른쪽 아래 더보기에서 ‘다른 브라우저로 열기’를 누르세요.'
  return navigator.mediaDevices ? '' : '이 브라우저에서는 카메라를 열 수 없습니다. Safari나 Chrome에서 여세요.'
}

export function JoinButton({ programId, runId }: { programId: string; runId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const blocked = useSyncExternalStore(() => () => undefined, cameraBlocked, () => '')
  return <>
    {blocked && <p className="distance">{blocked}</p>}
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
