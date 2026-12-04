'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'

export function AvailabilityForm({ id, paused, version }: { id: string; paused: boolean; version: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const label = paused ? '새 발급 재개' : '새 발급 중지'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const reason = new FormData(form).get('reason')
    setBusy(true)
    setMessage('')
    try {
      await questAdminRequest('quest-courses/' + id + '/availability', 'PATCH', { paused: !paused, version, reason })
      form.reset()
      setMessage(paused ? '새 발급을 재개했습니다.' : '새 발급을 중지했습니다.')
      router.refresh()
    } catch (error) {
      setMessage(questAdminMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <details><summary>{label}</summary>
    <form className="review-form operator-form" onSubmit={submit}>
      <label>변경 사유<textarea name="reason" required maxLength={300} rows={2} /></label>
      <button type="submit" disabled={busy}>{label}</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}
