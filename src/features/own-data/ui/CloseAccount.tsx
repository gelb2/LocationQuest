'use client'
import { useState } from 'react'
import { within } from '@/shared/ui/within'
import { Say, useSay } from '@/shared/ui/Say'

const problems: Record<string, string> = {
  PHOTOS_LEFT: '검사 중인 사진이 있습니다. 잠시 뒤 다시 누르세요.',
  OPERATOR: '운영자 계정은 권한을 모두 철회한 뒤 지울 수 있습니다.',
}

export function CloseAccount({ nickname }: { nickname: boolean }) {
  const say = useSay()
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function close() {
    setBusy(true)
    setMessage('')
    try {
      const result = await fetch('/api/me', { method: 'DELETE', signal: within(60) })
      if (result.ok) return location.assign('/')
      setMessage(problems[(await result.json()).code] ?? '계정을 지우지 못했습니다. 다시 누르세요.')
    } catch {
      setMessage('인터넷 연결을 확인하고 다시 누르세요.')
    }
    setBusy(false)
  }

  if (!asked) return <button type="button" className="secondary wide" onClick={() => setAsked(true)}><Say text="계정 지우기" /></button>
  return <>
    <p><strong><Say text="지워지는 것" /></strong> · <Say text={nickname ? '닉네임, 비밀번호, 로그인, 낸 사진, 위치 확인 기록, 순위 표시' : '로그인, 낸 사진, 위치 확인 기록, 순위 표시'} /></p>
    <p><strong><Say text="남는 것" /></strong> · <Say text="누구의 것인지 표시하지 않은 미션 결과와 시각, 제보한 장소 정보, 같은 파일인지 확인하는 값" /></p>
    <p><Say text="지운 계정은 되돌릴 수 없습니다." /></p>
    <button type="button" className="wide" disabled={busy} onClick={close}><Say text={busy ? '지우는 중' : '계정과 사진 지우기'} /></button>
    <button type="button" className="secondary wide" disabled={busy} onClick={() => setAsked(false)}><Say text="취소" /></button>
    {message && <p role="status">{say(message)}</p>}
  </>
}
