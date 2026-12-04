'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

const reasons: Record<string, string> = {
  approved: '표지판 전체가 보입니다.',
  needs_resubmission: '표지판 전체가 나오게 다시 찍으세요.',
  failed: '다른 장소의 사진입니다.',
}

export function ReviewForm({ id, version, valid }: { id: string; version: number; valid: boolean }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState(reasons[valid ? 'approved' : 'failed'])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = new FormData(event.currentTarget)
    setBusy(true)
    try {
      const result = await fetch('/api/admin/submissions/' + id + '/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ stateVersion: version, decision: body.get('decision'), reason: body.get('reason') }),
      })
      if (result.status === 409) {
        setMessage('접수 상태가 바뀌었습니다. 다시 확인하세요.')
        router.refresh()
        return
      }
      if (!result.ok) throw new Error()
      router.refresh()
    } catch {
      setMessage('판정 저장 상태를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form" onSubmit={send}>
    <label>판정
      <select name="decision" defaultValue={valid ? 'approved' : 'failed'}
        onChange={event => (!reason || Object.values(reasons).includes(reason)) && setReason(reasons[event.target.value])}>
        {valid && <option value="approved">승인</option>}
        <option value="needs_resubmission">재촬영 요청</option>
        <option value="failed">실패</option>
      </select>
    </label>
    <label>참가자에게 표시할 판정 사유<textarea name="reason" required maxLength={600} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label>
    <button type="submit" disabled={busy}>{busy ? '저장 확인 중' : '판정 저장'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
