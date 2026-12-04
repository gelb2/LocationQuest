'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type { QuestOfferResult } from '@/entities/quest/contract'
import type { Spot } from '@/entities/quest/distance'
import { DistanceNote } from '@/entities/quest/distance-note'
import { PlaceStill } from '@/entities/quest/place-still'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { durationLabel } from '@/shared/ui/quest-time'

export function QuestOfferPanel({ runId, initial, spot, place }: {
  runId: string; initial: QuestOfferResult; spot?: Spot; place?: string
}) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)
  const [current, setCurrent] = useState(initial)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const endpoint = '/api/runs/' + runId + '/quests'

  async function accept() {
    if (current.outcome !== 'offer' || inFlight.current) return
    inFlight.current = true
    key.current ??= crypto.randomUUID()
    setPending(true)
    setMessage('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
        body: JSON.stringify({ offerToken: current.offer.offerToken }),
      })
      if (response.status === 401) {
        setMessage('로그인이 만료됐습니다. 홈에서 다시 로그인하세요.')
        return
      }
      if (response.status === 409 && (await response.json()).code === 'OFFER_CHANGED') {
        const latest = await fetch(endpoint, { cache: 'no-store' })
        if (!latest.ok) throw new Error('Offer refresh failed')
        setCurrent(await latest.json())
        key.current = null
        setMessage('미션 상태가 바뀌었습니다. 새 안내를 확인하세요.')
        return
      }
      if (!response.ok) throw new Error('Acceptance failed')
      const result = await response.json()
      const issueId = result.quest.issueId
      setCurrent({ outcome: 'open', issueId })
      router.push('/quests/' + issueId)
    } catch {
      setMessage('수락 결과를 확인하지 못했습니다. 인터넷 연결을 확인하고 다시 누르세요.')
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <>
    {current.outcome === 'open' && <section className="mission-offer">
      <h2>수령한 미션</h2>
      {place && <><PlaceStill place={place} /><p className="order">{place}</p></>}
      <ButtonLink href={'/quests/' + current.issueId}>받은 미션 열기</ButtonLink>
    </section>}
    {current.outcome === 'no_candidate' && <p>수행할 수 있는 다음 미션이 없습니다.</p>}
    {current.outcome === 'offer' && <section className="mission-offer">
      <PlaceStill place={current.offer.place} />
      <h2>{current.offer.place}</h2>
      <p className="order">{current.offer.action}</p>
      <p>촬영 지점 · {current.offer.entrance}<br />제한 시간 · {durationLabel(current.offer.durationSeconds)}</p>
      {spot && current === initial && <DistanceNote spot={spot} limitSeconds={current.offer.durationSeconds} />}
      <button type="button" disabled={pending} onClick={accept}>{pending ? '수락 확인 중' : '미션 수락'}</button>
    </section>}
    {message && <p role="status">{message}</p>}
  </>
}
