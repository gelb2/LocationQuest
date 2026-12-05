'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { AffectedPlace } from '../contract'

const errors: Record<string, string> = {
  INVALID_PLACE_REASON: '중지 사유를 적고 장소를 하나 이상 고르세요.',
  STALE_PLACE_VERSION: '고른 장소 가운데 먼저 바뀐 곳이 있습니다. 새로고침한 뒤 다시 고르세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

export function PauseAffectedPlaces({ places }: { places: AffectedPlace[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function pause(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, input = new FormData(form)
    const chosen = places.filter(place => input.has('place-' + place.placeId)).map(({ placeId, versionId }) => ({ placeId, versionId }))
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/places/availability-batch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ places: chosen, reason: input.get('reason'), stopActive: input.has('stopActive') }),
      })
      const result = await response.json()
      if (!response.ok) return setMessage(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
      const stopped = result.places.reduce((sum: number, place: { stopped: number }) => sum + place.stopped, 0)
      setMessage(`${result.places.length}곳의 새 발급을 멈췄습니다.` + (stopped ? ` 진행 중 미션 ${stopped}개를 취소했습니다.` : ''))
      form.reset()
      router.refresh()
    } catch {
      setMessage('저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={pause}>
    <fieldset className="mission-fields">
      <legend>새 발급을 멈출 장소</legend>
      {places.map(place => <div key={place.placeId}>
        <label className="check"><input key={String(place.paused)} name={'place-' + place.placeId} type="checkbox" defaultChecked={place.change === 'removed' && !place.paused}
          disabled={place.paused} /><strong>{place.name}</strong>{` · ${place.change === 'removed' ? '새 판본에 없음' : '바뀜'}${place.paused ? ' · 이미 멈춤' : ''}`}</label>
        <p>{`${place.courses.length ? '열린 코스 ' + place.courses.join(', ') : '열린 코스 없음'} · 진행 중 미션 ${place.open}개`}</p>
      </div>)}
    </fieldset>
    <label>중지 사유<textarea name="reason" required maxLength={500} rows={2} /></label>
    <label className="check"><input name="stopActive" type="checkbox" />진행 중 미션도 취소</label>
    <button type="submit" disabled={busy}>고른 장소 새 발급 중지</button>
    {message && <p role="status">{message}</p>}
  </form>
}
