'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { featureKindLabel, featureStatusLabel, type FeatureChange } from '../contract'

const errors: Record<string, string> = {
  INVALID_RECHECK: '사유를 적고 특징을 하나 이상 고르세요.',
  STALE_FEATURE: '고른 특징 가운데 먼저 바뀐 것이 있습니다. 새로고침한 뒤 다시 고르세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })

/** Features a new source snapshot changed, with the courses that use them. A place administrator puts the chosen ones back to waiting. */
export function RecheckFeatures({ snapshotId, features, canRecheck }: { snapshotId: string; features: FeatureChange[]; canRecheck: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function recheck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, input = new FormData(form)
    const chosen = features.filter(feature => input.has('feature-' + feature.featureId)).map(({ featureId, revision }) => ({ featureId, revision }))
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`/api/admin/sources/${snapshotId}/rechecks`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ features: chosen, reason: input.get('reason') }),
      })
      const result = await response.json()
      if (!response.ok) return setMessage(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
      const reset = result.features.filter((feature: { outcome: string }) => feature.outcome === 'reset').length
      setMessage(`특징 ${reset}개를 현장 확인 전으로 돌렸습니다. 현장 확인 할 일에 다시 나옵니다.`)
      form.reset()
      router.refresh()
    } catch {
      setMessage('저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  const rows = features.map(feature => <div key={feature.featureId}>
    {canRecheck && !feature.marked
      ? <label className="check"><input name={'feature-' + feature.featureId} type="checkbox" defaultChecked /><strong>{feature.place}</strong>{` · ${featureKindLabel[feature.kind]} ${feature.value}`}</label>
      : <div><strong>{feature.place}</strong>{` · ${featureKindLabel[feature.kind]} ${feature.value}`}</div>}
    <p>{`${feature.change} · ${featureStatusLabel[feature.status]}`}</p>
    <p>{feature.courses.length ? '이 값을 미션에 쓰는 열린 코스 ' + feature.courses.join(', ') : '이 값을 미션에 쓰는 열린 코스 없음'}</p>
    {feature.marked && <p>{`현장 확인 전으로 돌림 · ${when.format(new Date(feature.marked.at))} · 담당 ${feature.marked.by}`}</p>}
    {canRecheck && <p><a href={'/admin/places/' + feature.placeId}>장소 화면</a></p>}
  </div>)
  if (!canRecheck || features.every(feature => feature.marked)) return <div className="mission-fields">{rows}{message && <p role="status">{message}</p>}</div>
  return <form className="review-form operator-form" onSubmit={recheck}>
    <fieldset className="mission-fields">
      <legend>현장 확인 전으로 돌릴 특징</legend>
      {rows}
    </fieldset>
    <label>사유<textarea name="reason" required maxLength={500} rows={2} /></label>
    <button type="submit" disabled={busy}>고른 특징 현장 확인 전으로 돌리기</button>
    {message && <p role="status">{message}</p>}
  </form>
}
