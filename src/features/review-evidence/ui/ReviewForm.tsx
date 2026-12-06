'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { decisions, keepTyped, saveDecision, signingIn, SigningInAgain, takeTyped, usualReason, type Decision } from './decision'

/** Saving opens the next photo. What was typed before an ended sign-in comes back here after signing in again (`owner`). */
export function ReviewForm({ id, version, valid, next, owner }: { id: string; version: number; valid: boolean; next: string; owner: string }) {
  const router = useRouter()
  const [decision, setDecision] = useState<Decision>(valid ? 'approved' : 'failed')
  const [reason, setReason] = useState(usualReason[decision])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const typed = takeTyped(owner, { id, version }, 'review')
    if (!typed || (!valid && typed.decision === 'approved')) return
    setDecision(typed.decision)
    setReason(typed.reason)
    setMessage('로그인 전에 적은 판정과 사유를 다시 넣었습니다.')
  }, [owner, id, version, valid])

  async function send(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      if (await saveDecision({ id, version }, decision, reason)) router.push(next)
      else setMessage('접수 상태가 바뀌었습니다. 다시 확인하세요.')
      router.refresh()
    } catch (error) {
      if (error instanceof SigningInAgain) keepTyped(owner, { id, version }, 'review', { decision, reason })
      setMessage(error instanceof SigningInAgain ? signingIn : '판정을 저장하지 못했습니다. 다시 누르세요.')
    } finally {
      setBusy(false)
    }
  }

  function choose(value: Decision) {
    if (!reason || Object.values(usualReason).includes(reason)) setReason(usualReason[value])
    setDecision(value)
  }

  return <form className="review-form" onSubmit={send}>
    <label>판정<select value={decision} onChange={event => choose(event.target.value as Decision)}>
      {(Object.keys(decisions) as Decision[]).filter(value => valid || value !== 'approved').map(value => <option key={value} value={value}>{decisions[value]}</option>)}
    </select></label>
    <label>참가자에게 표시할 판정 사유<textarea required maxLength={600} rows={3} value={reason} onChange={event => setReason(event.target.value)} /></label>
    <button type="submit" disabled={busy}>{busy ? '저장 중' : '판정 저장'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
