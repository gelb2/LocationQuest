'use client'

import { useEffect, useState } from 'react'

export function QuestTimer({ serverNow, deadlineAt }: { serverNow: string; deadlineAt: string }) {
  const total = Math.max(0, Date.parse(deadlineAt) - Date.parse(serverNow))
  const [seconds, setSeconds] = useState(Math.ceil(total / 1000))

  useEffect(() => {
    const started = performance.now()
    const tick = () => {
      const left = total - (performance.now() - started)
      setSeconds(Math.max(0, Math.ceil(left / 1000)))
      if (left <= 0) window.clearInterval(timer)
    }
    const timer = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [total])

  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  return <div className="clock">
    <span>{seconds === 0 ? '제출 시간 종료' : seconds <= 30 ? '마감 임박' : '남은 시간'}</span>
    <time aria-label="남은 시간" dateTime={'PT' + seconds + 'S'}>{time}</time>
  </div>
}
