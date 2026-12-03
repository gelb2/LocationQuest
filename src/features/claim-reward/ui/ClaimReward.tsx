'use client'
import { useState } from 'react'

export function ClaimReward({ awardId, initialPoints }: { awardId: string; initialPoints?: number }) {
  const [points, setPoints] = useState(initialPoints)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function claim() {
    setBusy(true)
    setError('')
    try {
      const result = await fetch('/api/rewards/' + awardId + '/claim', { method: 'POST' })
      if (!result.ok) throw new Error()
      setPoints((await result.json()).points)
    } catch {
      setError('수령 상태를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }
  return points ? <p role="status">시험 포인트 {points}점 수령</p> : <>
    <button type="button" disabled={busy} onClick={claim}>{busy ? '수령 확인 중' : '시험 보상 받기'}</button>
    {error && <p role="status">{error}</p>}
  </>
}
