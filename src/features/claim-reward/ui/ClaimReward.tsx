'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { within } from '@/shared/ui/within'

type RewardReceipt = { points: number; claimedAt: string }

export function ClaimReward({ awardId, points, initialReceipt }: { awardId: string; points: number; initialReceipt?: RewardReceipt }) {
  const router = useRouter()
  const [receipt, setReceipt] = useState(initialReceipt)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function claim() {
    setBusy(true)
    setError('')
    try {
      const result = await fetch('/api/rewards/' + awardId + '/claim', { method: 'POST', signal: within(15) })
      if (!result.ok) throw new Error()
      setReceipt(await result.json())
      router.refresh()
    } catch {
      setError('수령 상태를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return receipt ? <div role="status" className="reward">
    <p><strong>시험 포인트 {receipt.points}점 수령</strong></p>
    <p>수령 시각 · <time dateTime={receipt.claimedAt}>{formatQuestTime(receipt.claimedAt)}</time></p>
  </div> : <>
    <button type="button" className="wide" disabled={busy} onClick={claim}>{busy ? '수령 확인 중' : `시험 보상 받기 · ${points}점`}</button>
    {error && <p role="status">{error}</p>}
  </>
}
