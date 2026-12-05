'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { tooMany } from '@/shared/ui/too-many'

const errors: Record<string, string> = {
  INVALID_INVITE_CODE: '코드를 확인하세요. 영문과 숫자 10자입니다.',
  INVITE_NOT_FOUND: '맞는 코드가 없습니다. 받은 코드를 다시 확인하세요.',
  INVITE_EXPIRED: '기한이 지난 코드입니다. 운영자에게 새 코드를 받으세요.',
  INVITE_USED_UP: '참가 인원이 다 찬 코드입니다. 운영자에게 새 코드를 받으세요.',
  INVITE_REVOKED: '취소된 코드입니다. 운영자에게 새 코드를 받으세요.',
  INVITE_ATTEMPTS: '틀린 코드를 여러 번 넣었습니다. 한 시간 뒤에 다시 넣으세요.',
  TOO_MANY_REQUESTS: tooMany,
}

/** The code arrives in the address after #, so the server never logs it. */
export function JoinForm() {
  const router = useRouter()
  const field = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const code = decodeURIComponent(location.hash.slice(1))
    if (code && field.current) field.current.value = code
  }, [])

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/programs/join', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: new FormData(event.currentTarget).get('code') }),
      })
      const result = await response.json()
      if (!response.ok) return setMessage(errors[result.code] ?? '참가 결과를 확인하지 못했습니다. 다시 누르세요.')
      history.replaceState(null, '', location.pathname)
      if (result.runId) return router.push('/runs/' + result.runId)
      setMessage(result.outcome === 'joined' ? '참가했습니다. 운영자가 코스를 열면 첫 화면에 나옵니다.' : '이미 참가한 프로그램입니다.')
    } catch {
      setMessage('참가 결과를 확인하지 못했습니다. 인터넷 연결을 확인하고 다시 누르세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={join}>
    <label>참가 코드<input ref={field} name="code" required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>
    <button type="submit" disabled={busy}>참가하기</button>
    {message && <p role="status">{message}</p>}
  </form>
}
