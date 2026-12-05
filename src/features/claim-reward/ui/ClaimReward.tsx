'use client'
import { useEffect, useState } from 'react'
import { Icon } from '@/shared/ui/Icon'
import { celebrate } from '@/shared/ui/sound'
import { within } from '@/shared/ui/within'

/** Opening the result collects the points. A repeated request keeps the first one. `rose` is a new grade, `complete` the last place of the course. */
export function ClaimReward({ awardId, points, claimed, rose = false, complete = false }: { awardId: string; points: number; claimed: boolean; rose?: boolean; complete?: boolean }) {
  const [failed, setFailed] = useState(false)
  async function claim() {
    setFailed(false)
    setFailed(!await fetch('/api/rewards/' + awardId + '/claim', { method: 'POST', signal: within(15) }).then(result => result.ok, () => false))
  }
  useEffect(() => {
    if (claimed) return
    void claim()
    celebrate('award:' + awardId, { rose, complete })
  }, [])

  return failed ? <p role="status" className="distance">점수를 받지 못했습니다. <button type="button" className="secondary" onClick={claim}>점수 다시 받기</button></p>
    : <p role="status" className="score"><span><Icon name="star" />점수</span><strong>+{points}점</strong></p>
}
