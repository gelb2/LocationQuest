'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

const errors: Record<string, string> = {
  INSPECTION_STATE_CHANGED: '이미 다시 검사 중이거나 판정한 사진입니다. 새로고침하세요.',
  PHOTO_REVIEWER_REQUIRED: '사진 심사자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  NOT_FOUND: '사진을 찾지 못했습니다.',
}

export function RetryInspection({ id }: { id: string }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function retry() {
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/submissions/' + id + '/inspection', { method: 'POST', headers: { 'Idempotency-Key': key.current } })
      const result = await response.json()
      if (!response.ok) return setMessage(errors[result.code] ?? '요청 결과를 확인하지 못했습니다. 다시 누르세요.')
      key.current = null
      setMessage('검사 대기열에 다시 넣었습니다.')
      router.refresh()
    } catch {
      setMessage('요청 결과를 확인하지 못했습니다. 다시 누르세요.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="operator-actions">
    <button type="button" className="secondary" disabled={busy} onClick={retry}>다시 검사</button>
    {message && <p role="status">{message}</p>}
  </div>
}
