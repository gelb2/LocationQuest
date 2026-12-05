'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import qrcode from 'qrcode-generator'
import { useSubmit } from '@/shared/ui/use-submit'

const errors: Record<string, string> = {
  OPERATOR_CODE_FAILED: '인증 앱의 현재 코드를 확인하세요. 여러 번 틀리면 5분 뒤 다시 시도하세요.',
  OPERATOR_ALREADY_ENROLLED: '이미 등록한 인증 앱이 있습니다. 새로고침하세요.',
  ENROLLMENT_CODE_FAILED: '등록 코드를 확인하세요. 만료됐거나 이미 쓴 코드면 최고관리자에게 새 코드를 받으세요.',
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

/** Without an unexpired enrollment code from a super administrator, a first enrollment cannot start. */
export function OperatorCodeForm({ enrolled, nickname, codeReady }: { enrolled: boolean; nickname: string; codeReady: boolean }) {
  const router = useRouter()
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (enrolled) return
    setSecret(Array.from(crypto.getRandomValues(new Uint8Array(32)),
      byte => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[byte & 31]).join(''))
  }, [enrolled])

  const form = useSubmit(async data => {
    const code = data.get('code'), enrollmentCode = data.get('enrollmentCode')
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/session/operator', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(enrolled ? { code } : { code, secret, enrollmentCode }) })
      if (response.ok) router.refresh()
      else setMessage(errors[(await response.json()).code] ?? '확인하지 못했습니다. 다시 로그인하세요.')
    } catch {
      setMessage('연결을 확인하고 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  })

  if (!enrolled && !codeReady) {
    return <p role="status">쓸 수 있는 인증 앱 등록 코드가 없습니다. 최고관리자에게 등록 코드를 받은 뒤 새로고침하세요.</p>
  }
  const uri = `otpauth://totp/LocationQuest:${encodeURIComponent(nickname)}?secret=${secret}&issuer=LocationQuest`
  return <form className="review-form operator-form" {...form}>
    {!enrolled && secret && <>
      <p>최고관리자에게 받은 등록 코드를 넣고, 휴대폰 인증 앱으로 QR 코드를 찍어 앱에 나온 여섯 자리 코드를 입력하세요.</p>
      <label>등록 코드<input name="enrollmentCode" required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></label>
      <QrCode text={uri} />
      <p><a href={uri}>이 기기의 인증 앱에 추가</a></p>
      <p>앱에 직접 입력할 키<br /><strong className="recovery-code">{secret.replace(/(.{4})(?=.)/gu, '$1 ')}</strong></p>
    </>}
    <label>인증 앱 코드<input name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" /></label>
    <button type="submit" disabled={busy || (!enrolled && !secret)}>{enrolled ? '운영 화면 열기' : '인증 앱 등록'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}
