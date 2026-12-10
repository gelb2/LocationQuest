'use client'

import { useState, type FormEvent } from 'react'
import { accessPasswordMax, accessPasswordMin } from '@/shared/site-access/contract'

const errors: Record<string, string> = {
  INVALID_ACCESS_PASSWORD: '새 접근 암호를 4~32자로 입력하고 아래 칸에 같은 값을 입력하세요.',
  ACCESS_SETTINGS_CHANGED: '다른 최고관리자가 먼저 바꿨습니다. 이 화면을 새로 열어 주세요.',
  SITE_ACCESS_REQUIRED: '접근 암호를 다시 입력한 뒤 설정을 여세요.',
  AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
}

export function AccessSettingsForm({ version }: { version: number }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const input = new FormData(form)
    const password = input.get('password'), confirmation = input.get('confirmation')
    if (password !== confirmation) {
      setMessage('두 칸의 암호가 다릅니다. 같은 암호를 입력하세요.')
      return
    }

    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/settings/access', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, confirmation, version }),
      })
      if (response.ok) {
        form.reset()
        window.location.assign('/access?next=%2Fadmin%2Fsettings')
        return
      }
      const { code } = await response.json()
      setMessage(errors[code] ?? '암호를 바꾸지 못했습니다. 다시 시도하세요.')
    } catch {
      setMessage('서버에 연결하지 못했습니다. 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" method="post" onSubmit={save}>
    <label>새 접근 암호 (4~32자)<input name="password" type="password" autoComplete="new-password"
      minLength={accessPasswordMin} maxLength={accessPasswordMax * 2} required /></label>
    <label>새 접근 암호 확인<input name="confirmation" type="password" autoComplete="new-password"
      minLength={accessPasswordMin} maxLength={accessPasswordMax * 2} required /></label>
    <p>암호를 바꾸면 모든 브라우저에서 새 암호를 입력해야 합니다.</p>
    <button type="submit" disabled={busy}>{busy ? '저장 중' : '접근 암호 변경'}</button>
    {message && <p role="alert">{message}</p>}
  </form>
}
