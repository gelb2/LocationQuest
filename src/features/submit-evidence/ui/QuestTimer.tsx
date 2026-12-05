'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/shared/ui/Icon'
import { cueOnce } from '@/shared/ui/sound'
import { untimed } from '@/shared/ui/quest-time'

const hurry = 120

type Props = { issueId: string; serverNow: string; deadlineAt: string }

/** A mission without a time limit shows so in the same place and never asks about its end. */
export function QuestTimer(props: Props) {
  return untimed(props.deadlineAt, props.serverNow)
    ? <div className="clock"><span><Icon name="clock" />제한 시간</span><strong>없음</strong></div>
    : <Countdown {...props} />
}

function Countdown({ issueId, serverNow, deadlineAt }: Props) {
  const router = useRouter()
  const expirySent = useRef(false)
  const total = Math.max(0, Date.parse(deadlineAt) - Date.parse(serverNow))
  const [seconds, setSeconds] = useState(Math.ceil(total / 1000))
  const [expiryError, setExpiryError] = useState(false)

  useEffect(() => {
    const started = performance.now()
    let active = true
    function tick() {
      const left = total - (performance.now() - started)
      setSeconds(Math.max(0, Math.ceil(left / 1000)))
      if (left <= 0) {
        window.clearInterval(timer)
        // Only a clock that ran out on screen sounds; a mission opened after its end is told by the result.
        if (total > 0) cueOnce(issueId + ':expired', 'timeout')
        void confirmExpiry()
      }
    }

    async function confirmExpiry() {
      if (expirySent.current) return
      expirySent.current = true
      try {
        const response = await fetch('/api/quests/' + issueId + '/expire', { method: 'POST' })
        if (!response.ok) throw new Error('Expiry check failed')
        const current = await response.json()
        expirySent.current = current.state !== 'issued' && current.state !== 'needs_resubmission'
        if (active) router.refresh()
      } catch {
        expirySent.current = false
        if (active) setExpiryError(true)
      }
    }

    function handleReturn() {
      if (!document.hidden && total - (performance.now() - started) > 0) router.refresh()
      tick()
    }

    const timer = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', handleReturn)
    window.addEventListener('online', handleReturn)
    tick()
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', handleReturn)
      window.removeEventListener('online', handleReturn)
    }
  }, [issueId, total, router])

  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return <>
    <div className={seconds <= hurry ? 'clock hurry' : 'clock'}>
      <span aria-live="polite"><Icon name="clock" />{seconds === 0 ? '제출 시간 종료' : seconds <= hurry ? '마감 임박' : '남은 시간'}</span>
      <time aria-label="남은 시간" dateTime={'PT' + seconds + 'S'}>{time}</time>
    </div>
    {expiryError && <p role="status">마감 상태를 확인하지 못했습니다. 화면을 새로고침하세요.</p>}
  </>
}
