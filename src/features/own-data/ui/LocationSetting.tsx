'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { answerLocation, LocationQuestion } from '@/entities/account/location-question'
import { Say, useSay } from '@/shared/ui/Say'

export function LocationSetting({ agreed }: { agreed: boolean }) {
  const router = useRouter()
  const say = useSay()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!agreed) return <LocationQuestion key="ask" agree={say('위치 확인에 동의')} onAnswer={() => router.refresh()} />

  async function withdraw() {
    setBusy(true)
    setMessage('')
    try {
      await answerLocation(false)
      router.refresh()
    } catch {
      setMessage('동의를 거두지 못했습니다. 다시 누르세요.')
    }
    setBusy(false)
  }
  return <>
    <p><Say text="동의를 거두면 거리, 위치 오차와 확인한 시각을 모두 지웁니다. 다음 사진부터 운영자가 확인합니다." /></p>
    <button type="button" className="secondary wide" disabled={busy} onClick={withdraw}><Say text="위치 확인 동의 거두기" /></button>
    {message && <p role="status">{say(message)}</p>}
  </>
}
