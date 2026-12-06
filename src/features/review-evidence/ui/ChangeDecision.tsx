'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { keepTyped, saveDecision, signingIn, SigningInAgain, takeTyped } from './decision'

/** Turns a saved decision around. The earlier one stays in the history. A reason typed before an ended sign-in comes back here. */
export function ChangeDecision({ id, version, to, owner }: { id: string; version: number; to: 'approved' | 'failed'; owner: string }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const label = to === 'approved' ? '승인으로 바꾸기' : '실패로 바꾸기'

  useEffect(() => {
    const typed = takeTyped(owner, { id, version }, 'change')
    if (!typed || typed.decision !== to) return
    setReason(typed.reason)
    setMessage('로그인 전에 적은 사유를 다시 넣었습니다.')
  }, [owner, id, version, to])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      if (!await saveDecision({ id, version }, to, reason)) setMessage('판정이 먼저 바뀌었습니다. 다시 확인하세요.')
      router.refresh()
    } catch (error) {
      if (error instanceof SigningInAgain) keepTyped(owner, { id, version }, 'change', { decision: to, reason })
      setMessage(error instanceof SigningInAgain ? signingIn : '판정을 저장하지 못했습니다. 다시 누르세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form" onSubmit={send}>
    <label>참가자에게 표시할 변경 사유<textarea name="reason" required maxLength={600} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label>
    <p>참가자의 점수와 순위도 함께 바뀝니다.</p>
    <button type="submit" disabled={busy}>{busy ? '저장 중' : label}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
