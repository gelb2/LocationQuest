'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { PlaceTarget } from '../contract'
import { placeMessage, placeRequest } from './place-request'
import { Say, useSay } from '@/shared/ui/Say'

function useAction(done?: string) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function run(path: string, method: string, value: object, success: string) {
    setBusy(true)
    setMessage('')
    try {
      await placeRequest(path, method, value)
      setMessage(success)
      if (done) router.push(done)
      router.refresh()
    } catch (error) {
      setMessage(placeMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return { busy, message, run }
}

const reasonOf = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  return new FormData(event.currentTarget).get('reason')
}

export function PlaceAvailabilityForm({ placeId, paused }: { placeId: string; paused: boolean }) {
  const { busy, message, run } = useAction()
  const label = paused ? '새 발급 재개' : '새 발급 일시 중지'
  return <details><summary>{label}</summary>
    <form className="review-form operator-form" onSubmit={event => {
      const stopActive = new FormData(event.currentTarget).has('stopActive')
      run('/api/admin/places/' + placeId + '/availability', 'PATCH', { paused: !paused, reason: reasonOf(event), stopActive },
        paused ? '새 발급을 재개했습니다.' : stopActive ? '새 발급과 진행 중인 미션을 중지했습니다.' : '새 발급을 중지했습니다.')
    }}>
      {!paused && <label className="check"><input name="stopActive" type="checkbox" /> 진행 중인 미션도 중지하고 참가자에게 사유 표시</label>}
      <label>변경 사유<textarea name="reason" required maxLength={500} rows={2} /></label>
      <button type="submit" disabled={busy}>{label}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}

export function ClosePlaceForm({ target, publish, next }: { target: PlaceTarget; publish: boolean; next: string }) {
  const { busy, message, run } = useAction(next)
  const say = useSay()
  return <details open={!publish}><summary><Say text={publish ? '폐점 처리' : '장소나 찍을 것이 없습니다'} /></summary>
    <form className="review-form operator-form" onSubmit={event => {
      const reason = reasonOf(event)
      run('/api/place-submissions', 'POST', { operation: 'close', ...target, ...(publish ? { publishReason: reason } : {}) },
        publish ? '폐점 처리했습니다.' : '제보를 접수했습니다.')
    }}>
      {publish && <label>폐점 확인 내용<textarea name="reason" required maxLength={500} rows={2} /></label>}
      <button type="submit" disabled={busy}><Say text={publish ? '폐점 처리' : '없어진 장소로 제보'} /></button>
      {message && <p role="status">{say(message)}</p>}
    </form>
  </details>
}

export function ReviewPlaceForm({ submissionId }: { submissionId: string }) {
  const { busy, message, run } = useAction('/admin/place-submissions')
  return <form className="review-form operator-form" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    run('/api/admin/place-submissions/' + submissionId + '/review', 'POST',
      { decision: form.get('decision'), reason: form.get('reason') }, '판정을 저장했습니다.')
  }}>
    <label>판정<select name="decision" required defaultValue="">
      <option value="" disabled>판정 선택</option>
      <option value="published">공개</option>
      <option value="revision_requested">보완 요청</option>
      <option value="rejected">반려</option>
    </select></label>
    <label>판정 사유<textarea name="reason" required maxLength={500} rows={3} /></label>
    <button type="submit" disabled={busy}>판정 저장</button>
    {message && <p role="status">{message}</p>}
  </form>
}
