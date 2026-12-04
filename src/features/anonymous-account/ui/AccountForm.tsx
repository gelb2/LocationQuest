'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { sessionRequest } from './session-request'

const modes = {
  register: { path: '/api/session/nickname', button: '닉네임 등록', password: '비밀번호', autoComplete: 'new-password' },
  login: { path: '/api/session/login', button: '로그인', password: '비밀번호', autoComplete: 'current-password' },
  recover: { path: '/api/session/recover', button: '비밀번호 바꾸기', password: '새 비밀번호', autoComplete: 'new-password' },
}

export function AccountForm({ mode, next = '/account' }: { mode: keyof typeof modes; next?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')
  const form = modes[mode]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setMessage('')
    try {
      const { recoveryCode } = await sessionRequest(form.path, input)
      if (recoveryCode) setCode(recoveryCode)
      else {
        router.push(next)
        router.refresh()
      }
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (code) return <div role="status">
    <p>복구코드를 저장하세요. 비밀번호를 잊으면 이 코드로 다시 정합니다. 이 화면을 닫으면 다시 볼 수 없습니다.</p>
    <p><strong className="recovery-code">{code}</strong></p>
    <button type="button" onClick={() => {
      router.push(next)
      router.refresh()
    }}>저장했습니다</button>
  </div>
  return <form className="review-form operator-form" onSubmit={submit}>
    <label>닉네임<input name="nickname" required minLength={2} maxLength={20} autoComplete="username" /></label>
    {mode === 'recover' && <label>복구코드<input name="recoveryCode" required maxLength={60} autoComplete="off" /></label>}
    <label>{form.password}<input name="password" type="password" required minLength={8} maxLength={100} autoComplete={form.autoComplete} /></label>
    <button type="submit" className={mode === 'login' ? 'secondary' : undefined} disabled={busy}>{form.button}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
