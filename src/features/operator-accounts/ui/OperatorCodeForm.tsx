'use client'

import { useEffect, useState } from 'react'
import qrcode from 'qrcode-generator'
import { answerOf, requestProblem, serverError } from '@/shared/ui/request-problem'
import { useSubmit } from '@/shared/ui/use-submit'
import { within } from '@/shared/ui/within'

const errors: Record<string, string> = {
  OPERATOR_CODE_FAILED: '인증 앱의 현재 코드를 확인하세요. 여러 번 틀리면 5분 뒤 다시 시도하세요.',
  OPERATOR_ALREADY_ENROLLED: '이미 등록한 인증 앱이 있습니다. 새로고침하세요.',
  OPERATOR_ROLE_REQUIRED: '운영 역할이 없는 계정입니다. 최고관리자에게 역할을 받은 뒤 다시 로그인하세요.',
  AUTH_REQUIRED: '로그인이 끝났습니다. 새로고침한 뒤 아이디와 비밀번호를 다시 넣으세요.',
}

function QrCode({ text }: { text: string }) {
  const code = qrcode(0, 'M')
  code.addData(text)
  code.make()
  const size = code.getModuleCount()
  let path = ''
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    if (code.isDark(row, column)) path += `M${column} ${row}h1v1h-1z`
  }
  return <svg className="qr" viewBox={`-4 -4 ${size + 8} ${size + 8}`} role="img" aria-label="인증 앱 등록 QR 코드" shapeRendering="crispEdges">
    <rect x={-4} y={-4} width={size + 8} height={size + 8} fill="#fff" /><path d={path} fill="#000" />
  </svg>
}

/**
 * The second step after the password. The first time, the browser makes the key, shows it as a QR code and sends it with the first
 * code; the server keeps it sealed. After that only the 6-digit code. `next` is the operator page to open when it is accepted.
 */
export function OperatorCodeForm({ enrolled, username, next }: { enrolled: boolean; username: string; next: string }) {
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (enrolled) return
    setSecret(Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[byte & 31]).join(''))
  }, [enrolled])

  const form = useSubmit(async data => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/admin/session/code', { method: 'POST', signal: within(20), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(enrolled ? { code: data.get('code') } : { code: data.get('code'), secret }) })
      // A new document, so the operator frame draws with the menus of this account.
      if (response.ok) return window.location.assign(next)
      setMessage(errors[(await answerOf(response)).code ?? ''] ?? (response.status >= 500 ? serverError : '확인하지 못했습니다. 다시 로그인하세요.'))
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setBusy(false)
    }
  })

  const uri = `otpauth://totp/LocationQuest:${encodeURIComponent(username)}?secret=${secret}&issuer=LocationQuest`
  return <form className="review-form operator-form" {...form}>
    {!enrolled && secret && <>
      <p>휴대폰 인증 앱(Google Authenticator, Microsoft Authenticator처럼 6자리 시간 코드를 만드는 앱)으로 QR 코드를 찍고, 앱에 나온 6자리를 넣으세요. 이 등록은 처음 한 번만 합니다.</p>
      <QrCode text={uri} />
      <p><a href={uri}>이 기기의 인증 앱에 추가</a></p>
      <p>앱에 직접 입력할 키<br /><strong className="recovery-code">{secret.replace(/(.{4})(?=.)/gu, '$1 ')}</strong></p>
    </>}
    <label>인증 앱 코드<input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" /></label>
    <button type="submit" disabled={busy || (!enrolled && !secret)}>{busy ? '확인 중' : enrolled ? '운영 화면 열기' : '인증 앱 등록'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
