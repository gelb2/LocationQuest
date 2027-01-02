'use client'
import { useState } from 'react'
import { requestProblem } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'
import { Say, useSay } from '@/shared/ui/Say'

export async function answerLocation(agreed: boolean) {
  const result = await fetch('/api/me/location', {
    method: 'PUT', signal: within(15), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agreed }),
  })
  if (!result.ok) throw new Error()
}

/** Asked once, before the first position leaves the phone. The caller opens the next step after either answer. */
export function LocationQuestion({ agree, decline, onAnswer }: { agree: string; decline?: string; onAnswer: (agreed: boolean) => void }) {
  const say = useSay()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function answer(agreed: boolean) {
    setBusy(true)
    setMessage('')
    try {
      await answerLocation(agreed)
      onAnswer(agreed)
    } catch (error) {
      setMessage(requestProblem(error))
      setBusy(false)
    }
  }

  return <div className="location-question">
    <h2><Say text="위치 확인 동의" /></h2>
    <p><Say text="촬영 지점 15m 안에서 찍었는지 확인하려고, 사진을 낼 때 휴대폰 위치를 서버로 보냅니다." /></p>
    <p><strong><Say text="보관" /></strong> · <Say text="촬영 지점까지 거리와 위치 오차 30일, 확인한 시각 6개월. 좌표는 저장하지 않습니다." /></p>
    <p><strong><Say text="동의하지 않으면" /></strong> · <Say text="운영자가 사진을 확인하므로 결과가 늦게 나옵니다. 미션은 그대로 할 수 있습니다. 만 14세 미만은 동의하지 않고 참여하세요." /></p>
    <p className="back"><a href="/location-terms"><Say text="위치기반서비스 이용약관" /></a></p>
    <button type="button" className="wide" disabled={busy} onClick={() => answer(true)}>{agree}</button>
    {decline && <button type="button" className="secondary wide" disabled={busy} onClick={() => answer(false)}>{decline}</button>}
    {message && <p role="status"><Say text="답을 저장하지 못했습니다." /> {say(message)}</p>}
  </div>
}
