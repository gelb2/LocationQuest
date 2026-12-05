'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

const errors: Record<string, string> = {
  INVALID_FEATURE: '종류와 이름, 확인한 날과 내용을 적으세요.',
  FEATURE_CHANGED: '다른 담당자가 먼저 바꿨습니다. 새로고침하세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  NOT_FOUND: '장소나 특징을 찾지 못했습니다.',
}

async function send(path: string, body: object) {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
  return result
}

export function CheckFeatureForm({ place, feature, revision }: { place: string; feature: string; revision: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await send(`/api/admin/places/${place}/features/${feature}`, { revision, note: new FormData(event.currentTarget).get('note') })
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }
  return <details><summary>현장 확인 기록</summary>
    <form className="review-form operator-form" onSubmit={check}>
      <label>촬영 지점에서 본 날과 내용<textarea name="note" required maxLength={500} rows={2} /></label>
      <button type="submit" disabled={busy}>현장에서 확인함</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}

export function AddFeatureForm({ place }: { place: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, input = new FormData(form)
    setBusy(true)
    setMessage('')
    try {
      const result = await send(`/api/admin/places/${place}/features`, { kind: input.get('kind'), value: input.get('value'), note: input.get('note') })
      form.reset()
      setMessage(result.outcome === 'added' ? '특징을 더했습니다.' : '이미 있는 특징입니다.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }
  return <form className="review-form operator-form" onSubmit={add}>
    <label>종류<select name="kind" required defaultValue="facility">
      <option value="facility">시설</option><option value="stream">옆을 흐르는 하천</option><option value="stop_number">정류장 표지 번호</option>
    </select></label>
    <label>이름<input name="value" required maxLength={60} /></label>
    <label>확인한 날과 내용<textarea name="note" required maxLength={500} rows={2} /></label>
    <button type="submit" disabled={busy}>현장에서 본 특징 더하기</button>
    {message && <p role="status">{message}</p>}
  </form>
}
