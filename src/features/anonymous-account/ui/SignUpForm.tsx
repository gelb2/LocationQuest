'use client'
// 정본: [익명 계정](../../../../WEB-ARCHITECTURE-CANON.md#익명-계정)
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { announceAccount } from '@/shared/ui/AccountLinks'
import { cameraPage } from '@/shared/ui/camera-page'
import { keepRecoveryCode } from '@/shared/ui/RecoveryNotice'
import { useSubmit } from '@/shared/ui/use-submit'
import { sessionRequest } from './session-request'

type Field = 'nickname' | 'password' | 'passwordAgain' | 'form'
/** Which box a refusal belongs under. */
const fieldOf: Record<string, Field> = { NICKNAME_TAKEN: 'nickname', INVALID_NICKNAME: 'nickname', INVALID_PASSWORD: 'password', PASSWORD_MISMATCH: 'passwordAgain' }

/** Nickname, password and the password again: three boxes, then the account opens and the screen asked for follows. */
export function SignUpForm({ next }: { next: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<{ field: Field; text: string }>()
  const form = useSubmit(async data => {
    const value = Object.fromEntries(data) as Record<string, string>
    if (value.password.length < 8) return setRefusal({ field: 'password', text: '비밀번호는 8자 이상으로 정하세요.' })
    if (value.password !== value.passwordAgain) return setRefusal({ field: 'passwordAgain', text: '두 비밀번호가 다릅니다.' })
    setBusy(true)
    setRefusal(undefined)
    try {
      const { recoveryCode } = await sessionRequest('/api/session/signup', value)
      if (recoveryCode) keepRecoveryCode(recoveryCode)
      announceAccount()
      if (cameraPage(next)) return window.location.assign(next)
      router.push(next)
      router.refresh()
    } catch (error) {
      const { message, cause } = error as Error & { cause?: string }
      setRefusal({ field: fieldOf[cause ?? ''] ?? 'form', text: message })
      setBusy(false)
    }
  })
  const under = (field: Field) => refusal?.field === field && <p className="refusal" role="alert">{refusal.text}</p>
  return <form className="review-form operator-form" {...form}>
    <label>닉네임<input name="nickname" required maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
    {under('nickname')}
    <label>비밀번호<input name="password" type="password" required maxLength={100} autoComplete="new-password" /></label>
    {under('password')}
    <label>비밀번호 다시 입력<input name="passwordAgain" type="password" required maxLength={100} autoComplete="new-password" /></label>
    {under('passwordAgain')}
    <button type="submit" disabled={busy}>{busy ? '가입하는 중' : '회원가입'}</button>
    {under('form')}
  </form>
}
