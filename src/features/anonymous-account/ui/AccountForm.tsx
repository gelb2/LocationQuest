'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { cameraPage } from '@/shared/ui/camera-page'
import { useSubmit } from '@/shared/ui/use-submit'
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
  // A mission or the phone check loads as a new page, so its own camera permission applies.
  const go = () => {
    if (cameraPage(next)) return window.location.assign(next)
    router.push(next)
    router.refresh()
  }
  const sending = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const { recoveryCode } = await sessionRequest(form.path, Object.fromEntries(data))
      if (recoveryCode) setCode(recoveryCode)
      else go()
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  })

  if (code) return <div role="status">
    {mode === 'recover' && <p>비밀번호를 바꿨습니다. 전에 쓰던 복구코드는 쓸 수 없습니다.</p>}
    <p>복구코드를 저장하세요. 비밀번호를 잊으면 이 코드로 다시 정합니다. 이 화면을 닫으면 다시 볼 수 없습니다.</p>
    <p><strong className="recovery-code">{code}</strong></p>
    <p className="pair">
      <button type="button" onClick={() => navigator.clipboard.writeText(code).then(() => setMessage('복구코드를 복사했습니다. 메모에 붙여 넣으세요.'),
        () => setMessage('복사하지 못했습니다. 코드를 적어 두세요.'))}>코드 복사</button>
      <button type="button" className="secondary" onClick={go}>닫기</button>
    </p>
    {message && <p>{message}</p>}
  </div>
  return <form className="review-form operator-form" {...sending}>
    <label>닉네임<input name="nickname" required minLength={2} maxLength={20} autoComplete="username" /></label>
    {mode === 'recover' && <label>복구코드<input name="recoveryCode" required maxLength={60} autoComplete="off" /></label>}
    <label>{form.password}<input name="password" type="password" required minLength={8} maxLength={100} autoComplete={form.autoComplete} /></label>
    <button type="submit" className={mode === 'login' ? 'secondary' : undefined} disabled={busy}>{form.button}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
