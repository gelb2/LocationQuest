'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type { QuestOfferResult } from '@/entities/quest/contract'
import { approvalRadius, metersBetween, walkMinutes, type Spot } from '@/entities/quest/distance'
import { Distance, metersTo } from '@/entities/quest/distance-note'
import { PlaceStill } from '@/entities/quest/place-still'
import { roughPosition } from '@/entities/quest/position'
import { usePosition } from '@/entities/quest/use-position'
import { WayThere } from '@/entities/quest/way-there'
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
  const { following, reading, start } = usePosition()
  const endpoint = '/api/runs/' + runId + '/quests'
  const point = current === initial ? spot : undefined
  const [checked, setChecked] = useState<number | null>(null)
  const meters = point ? metersTo(point, reading) ?? checked : null
  const tooFar = (distance: number) => current.outcome === 'offer' && walkMinutes(distance) * 60 > current.offer.durationSeconds
  const arrived = meters !== null && meters <= approvalRadius
  const far = meters !== null && tooFar(meters)

  /** A mission that runs out never comes back, so the first tap checks that the place can be reached in time. */
  async function checkAndAccept() {
    if (point && meters === null) {
      setPending(true)
      const here = await roughPosition()
      const distance = here && metersBetween(here, point)
      if (distance && tooFar(distance)) {
        setChecked(distance)
        setPending(false)
        return start()
      }
    }
    await accept()
  }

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
      router.push('/quests/' + issueId + (arrived ? '#camera' : ''))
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
      <p>제한 시간 · {durationLabel(current.offer.durationSeconds)}</p>
      {point && following && <Distance reading={reading} meters={meters}>{far && '제한 시간 안에 도착할 수 없습니다. 가까이 간 뒤 수락하세요.'}</Distance>}
      {far && point && <WayThere place={current.offer.place} spot={point} />}
      <button type="button" className={far ? 'secondary' : undefined} disabled={pending} onClick={checkAndAccept}>
        {pending ? '확인 중' : arrived ? '미션 수락하고 카메라 열기' : '미션 수락'}</button>
    </section>}
    {message && <p role="status">{message}</p>}
  </>
}
