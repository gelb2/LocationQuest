'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { saveDecision, signingIn, SigningInAgain } from './decision'

/** Turns a saved decision around. The earlier one stays in the history. */
export function ChangeDecision({ id, version, to }: { id: string; version: number; to: 'approved' | 'failed' }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const label = to === 'approved' ? '승인으로 바꾸기' : '실패로 바꾸기'

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get('reason'))
    setBusy(true)
    setMessage('')
    try {
      if (!await saveDecision({ id, version }, to, reason)) setMessage('판정이 먼저 바뀌었습니다. 다시 확인하세요.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof SigningInAgain ? signingIn : '판정을 저장하지 못했습니다. 다시 누르세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form" onSubmit={send}>
    <label>참가자에게 표시할 변경 사유<textarea name="reason" required maxLength={600} rows={3} /></label>
    <p>참가자의 점수와 순위도 함께 바뀝니다.</p>
    <button type="submit" disabled={busy}>{busy ? '저장 중' : label}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
