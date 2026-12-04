'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type { QuestOfferResult } from '@/entities/quest/contract'
import { PlaceStill } from '@/entities/quest/place-still'

export function QuestOfferPanel({ runId, initial }: { runId: string; initial: QuestOfferResult }) {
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
      setMessage('수락 결과를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <>
    {current.outcome === 'open' && <section className="mission-offer">
      <h2>수령한 미션</h2>
      <p><Link href={'/quests/' + current.issueId}>받은 미션 열기</Link></p>
    </section>}
    {current.outcome === 'no_candidate' && <p>수행할 수 있는 다음 미션이 없습니다.</p>}
    {current.outcome === 'offer' && <section className="mission-offer">
      <PlaceStill place={current.offer.place} />
      <h2>{current.offer.place}</h2>
      <p className="order">{current.offer.action}</p>
      <p>촬영 지점 · {current.offer.entrance}</p>
      <p>제한 시간 · {durationLabel(current.offer.durationSeconds)}</p>
      <button type="button" disabled={pending} onClick={accept}>{pending ? '수락 확인 중' : '미션 수락'}</button>
    </section>}
    {message && <p role="status">{message}</p>}
  </>
}

function durationLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  if (!minutes) return remainder + '초'
  return remainder ? minutes + '분 ' + remainder + '초' : minutes + '분'
}
