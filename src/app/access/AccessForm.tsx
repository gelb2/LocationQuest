'use client'

import { useState, type FormEvent } from 'react'
import { accessPasswordMax, accessPasswordMin } from '@/shared/site-access/contract'

export function AccessForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [numeric, setNumeric] = useState(true)

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (response.ok) {
        window.location.assign(next)
        return
      }
      if (response.status === 401) setMessage('접근 암호가 틀렸습니다. 다시 입력하세요.')
      else if (response.status === 429) {
        const minutes = Math.max(1, Math.ceil(Number(response.headers.get('Retry-After')) / 60))
        setMessage(`입력이 잠겼습니다. ${minutes}분 뒤 다시 시도하세요.`)
      } else if (response.status === 400) setMessage('접근 암호를 4~32자로 입력하세요.')
      else setMessage('암호를 확인하지 못했습니다. 다시 시도하세요.')
    } catch {
      setMessage('서버에 연결하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form" method="post" action="/api/access" onSubmit={enter}>
    <label>암호<input name="password" type="password" inputMode={numeric ? 'numeric' : 'text'} autoComplete="current-password"
      minLength={accessPasswordMin} maxLength={accessPasswordMax * 2} required /></label>
    <button type="button" className="secondary" onClick={() => setNumeric(!numeric)}>{numeric ? '문자 키보드' : '숫자 키패드'}</button>
    <button type="submit" disabled={busy}>{busy ? '확인 중' : '입장'}</button>
    {message && <p role="alert">{message}</p>}
  </form>
}
