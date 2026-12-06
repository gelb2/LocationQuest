'use client'

import { useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { useSubmit } from '@/shared/ui/use-submit'
import { sessionRequest } from './session-request'

/** The account stays in the browser where it was made, so this has to be known before joining. */
function cameraBlocked() {
  if (/KAKAOTALK/iu.test(navigator.userAgent) && /Android/iu.test(navigator.userAgent)) return '카카오톡 안에서 열었습니다. 기록은 참가한 브라우저에만 남으니 더보기 메뉴에서 ‘다른 브라우저로 열기’를 누른 뒤 참가하세요.'
  return navigator.mediaDevices ? '' : '이 브라우저에서는 카메라를 열 수 없습니다. Safari나 Chrome에서 여세요.'
}

/** `race` is the code of the friend whose link was opened. */
export function JoinButton({ programId, runId, race }: { programId: string; runId: string; race?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const blocked = useSyncExternalStore(() => () => undefined, cameraBlocked, () => '')
  const form = useSubmit(async () => {
    setBusy(true)
    setMessage('')
    try {
      await sessionRequest('/api/programs/' + programId + '/join')
      router.push('/runs/' + runId + (race ? '?with=' + race : ''))
      router.refresh()
    } catch (error) {
      setMessage((error as Error).message)
      setBusy(false)
    }
  })
  return <form {...form}>
    {blocked && <p className="distance">{blocked}</p>}
    <button type="submit" className="wide" disabled={busy}>{busy ? '참가하는 중' : '참가하기'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
