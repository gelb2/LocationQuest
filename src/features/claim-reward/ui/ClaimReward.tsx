'use client'
import { useEffect, useState } from 'react'
import { within } from '@/shared/ui/within'

/** Opening the result collects the points. A repeated request keeps the first one. */
export function ClaimReward({ awardId, points, claimed }: { awardId: string; points: number; claimed: boolean }) {
  const [state, setState] = useState(claimed ? 'kept' : 'asking')
  async function claim() {
    setState('asking')
    const saved = await fetch('/api/rewards/' + awardId + '/claim', { method: 'POST', signal: within(15) }).then(result => result.ok, () => false)
    setState(saved ? 'new' : 'failed')
  }
  useEffect(() => {
    if (!claimed) void claim()
  }, [])

  return state === 'failed' ? <p role="status" className="distance">점수를 받지 못했습니다. <button type="button" className="secondary" onClick={claim}>점수 다시 받기</button></p>
    : <p role="status" className={'score ' + state}><span>점수</span><strong>+{points}점</strong></p>
}
