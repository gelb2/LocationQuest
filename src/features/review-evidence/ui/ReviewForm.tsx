'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { decisions, saveDecision, signingIn, SigningInAgain, usualReason, type Decision } from './decision'

/** Saving opens the next photo. */
export function ReviewForm({ id, version, valid, next }: { id: string; version: number; valid: boolean; next: string }) {
  const router = useRouter()
  const [decision, setDecision] = useState<Decision>(valid ? 'approved' : 'failed')
  const [reason, setReason] = useState(usualReason[decision])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      if (await saveDecision({ id, version }, decision, reason)) router.push(next)
      else setMessage('접수 상태가 바뀌었습니다. 다시 확인하세요.')
      router.refresh()
    } catch (error) {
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
