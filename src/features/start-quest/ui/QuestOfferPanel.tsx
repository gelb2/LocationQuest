'use client'

import Link from '@/shared/ui/Link'
import { useRef, useState } from 'react'
import type { QuestOffer, QuestOfferResult } from '@/entities/quest/contract'
import { approvalRadius, metersBetween, walkMinutes, type Spot } from '@/entities/quest/distance'
import { Distance, metersTo } from '@/entities/quest/distance-note'
import { MissionMap } from '@/entities/quest/mission-map'
import { roughPosition } from '@/entities/quest/position'
import { usePosition } from '@/entities/quest/use-position'
import { WayThere } from '@/entities/quest/way-there'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { Icon } from '@/shared/ui/Icon'
import { cueAndLeave } from '@/shared/ui/sound'
import { limitLabel, timeLimited } from '@/shared/ui/quest-time'
import { answerOf, requestProblem } from '@/shared/ui/request-problem'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

/** `spots` are the photo points of the offered mission and of the missed one. `skipped` names the places passed over, whose second chance reads so. */
export function QuestOfferPanel({ runId, initial, spots, place, retry: wanted, skipped = [] }: {
  runId: string; initial: QuestOfferResult; spots: (Spot | undefined)[]; place?: string; retry: boolean; skipped?: string[]
}) {
  const missed = wanted && initial.outcome === 'offer' ? initial.missed : undefined
  const key = useRef<string | null>(null)
  const inFlight = useRef(false)
  const unanswered = useRef(false)
  const [current, setCurrent] = useState<QuestOfferResult>(missed ? { outcome: 'offer', offer: missed } : initial)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const { following, reading, start } = usePosition()
  const endpoint = '/api/runs/' + runId + '/quests'
  const initialRetry = initial.outcome === 'offer' && initial.offer.retry
  const [retrying, setRetrying] = useState(!!missed)
  // The page may have been read again since, with the same offer in a new object.
  const first = current.outcome === 'offer' && initial.outcome === 'offer' && current.offer.offerToken === initial.offer.offerToken
  const point = first ? spots[0] : retrying ? spots[1] : undefined
  const [checked, setChecked] = useState<number | null>(null)
  const meters = point ? metersTo(point, reading) ?? checked : null
  const limited = current.outcome === 'offer' && timeLimited(current.offer.durationSeconds)
  const tooFar = (distance: number) => limited && walkMinutes(distance) * 60 > current.offer.durationSeconds
  const arrived = meters !== null && meters <= approvalRadius
  const far = meters !== null && tooFar(meters)

  function retry(missed: QuestOffer) {
    setChecked(null)
    setRetrying(true)
    setCurrent({ outcome: 'offer', offer: missed })
  }

  /** A mission that runs out comes back only once, so the first tap checks that the place can be reached in time. */
  async function checkAndAccept() {
    if (limited && point && meters === null && !unanswered.current) {
      setPending(true)
      setMessage('')
      const here = await roughPosition()
      if (here === 'silent') {
        unanswered.current = true
        setPending(false)
        return setMessage('현재 위치를 확인하지 못했습니다. 촬영 지점이 가까우면 다시 눌러 수락하세요.')
      }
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
        signal: within(15),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
        body: JSON.stringify({ offerToken: current.offer.offerToken }),
      })
      if (response.status === 401) {
        setMessage('로그인이 끝났습니다. 내 기록에서 다시 로그인하세요.')
        return
      }
      const conflict = response.status === 409 ? (await answerOf(response)).code : undefined
      if (conflict === 'ISSUANCE_PAUSED') return setMessage('지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.')
      if (conflict === 'OFFER_CHANGED') {
        const latest = await fetch(endpoint, { cache: 'no-store' })
        if (!latest.ok) throw new Error('Offer refresh failed')
        setCurrent(await latest.json())
        setRetrying(false)
        key.current = null
        setMessage('미션 내용이 바뀌었습니다. 다시 읽고 수락하세요.')
        return
      }
      if (response.status === 429) return setMessage(tooMany)
      if (!response.ok) throw new Error('Acceptance failed')
      const result = await response.json()
      const issueId = result.quest.issueId
      setCurrent({ outcome: 'open', issueId })
      // A new page, so the mission screen's camera permission applies. It opens once the accept sound has played.
      cueAndLeave('accept', () => window.location.assign('/quests/' + issueId + (arrived ? '#camera' : '')))
    } catch (error) {
      setMessage('수락 결과를 확인하지 못했습니다. ' + requestProblem(error))
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <>
    {current.outcome === 'open' && <section className="mission-offer">
      {place ? <><MissionMap place={place} /><h2>{place}</h2></> : <p>받은 미션을 끝내면 다음 미션을 받습니다.</p>}
      <ButtonLink href={'/quests/' + current.issueId}>미션 열기</ButtonLink>
    </section>}
    {current.outcome === 'no_candidate' && <p>받을 수 있는 미션이 없습니다.</p>}
    {current.outcome === 'offer' && <section className="mission-offer">
      <MissionMap key={current.offer.place} place={current.offer.place} entrance={current.offer.entrance} spot={point} />
      <h2>{current.offer.place}</h2>
      <p className="order">{current.offer.action}</p>
      <ul className="facts"><li><Icon name="clock" />{limitLabel(current.offer.durationSeconds)}</li></ul>
      {current.offer.retry && <p>이번에 사진을 내지 못하면 이 장소는 다시 받을 수 없습니다.</p>}
      {point && following && <Distance reading={reading} meters={meters}>{far && '제한 시간 안에 도착할 수 없습니다. 가까이 간 뒤 수락하세요.'}</Distance>}
      {far && point && <WayThere place={current.offer.place} spot={point} />}
      <button type="button" className={far ? 'secondary' : undefined} disabled={pending} onClick={checkAndAccept}>
        {pending ? '확인 중' : arrived ? '미션 수락하고 카메라 열기' : '미션 수락'}</button>
      {far && <p className="back"><Link href="/#courses">다른 코스 보기</Link></p>}
      {retrying && !initialRetry && <button type="button" className="secondary" disabled={pending} onClick={() => {
        setChecked(null)
        setRetrying(false)
        setCurrent(initial)
      }}>다음 미션 보기</button>}
      {current.missed && <button type="button" className="secondary" disabled={pending} onClick={() => retry(current.missed!)}>{skipped.includes(current.missed.place) ? '건너뛴 장소' : '놓친 미션'} 다시 하기 · {current.missed.place}</button>}
    </section>}
    {message && <p role="status">{message}</p>}
  </>
}
