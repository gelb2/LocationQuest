'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'
import { skipReasons, type SkipReason } from '@/entities/quest/contract'
import { answerOf, requestProblem } from '@/shared/ui/request-problem'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

/** Folded under the mission. Opening it tells what a skip costs before anything is sent. */
export function SkipPlace({ issueId }: { issueId: string }) {
  const router = useRouter()
  const group = useId()
  const [reason, setReason] = useState<SkipReason | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  async function skip() {
    if (!reason) return
    setPending(true)
    setMessage('')
    try {
      const response = await fetch('/api/quests/' + issueId + '/skip', {
        method: 'POST', signal: within(15), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
      })
      if (response.status === 429) return setMessage(tooMany)
      if (response.status === 409) {
        setMessage((await answerOf(response)).code === 'DEADLINE_PASSED' ? '제한 시간이 지났습니다.' : '미션 상태가 바뀌었습니다.')
        return router.refresh()
      }
      if (!response.ok) throw new Error('Skip failed')
      router.refresh()
    } catch (error) {
      setMessage('건너뛰지 못했습니다. ' + requestProblem(error))
    } finally {
      setPending(false)
    }
  }

  return <details className="skip-place">
    <summary>이 장소 건너뛰기</summary>
    <p>건너뛴 장소는 점수와 찾은 수에 들어가지 않고, 한 번 다시 받을 수 있습니다. 코스마다 한 곳까지는 건너뛰어도 완주합니다.</p>
    <fieldset>
      <legend>찍을 수 없는 이유</legend>
      {(Object.entries(skipReasons) as [SkipReason, string][]).map(([key, label]) => <label key={key}>
        <input type="radio" name={group} value={key} checked={reason === key} onChange={() => setReason(key)} />{label}
      </label>)}
    </fieldset>
    <button type="button" className="secondary" disabled={!reason || pending} onClick={skip}>{pending ? '건너뛰는 중' : '건너뛰기'}</button>
    {message && <p role="status">{message}</p>}
  </details>
}
