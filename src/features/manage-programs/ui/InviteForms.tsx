'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { programLabel, type ProgramOption } from '@/entities/program/contract'

const errors: Record<string, string> = {
  INVALID_INVITE: '사용 인원(1~1,000명)과 만료 시각(30일 안)을 확인하세요.',
  INVALID_REASON: '취소 사유를 적으세요.',
  NOT_FOUND: '프로그램이나 초대 코드를 찾지 못했습니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

async function send(path: string, method: string, body: object) {
  const response = await fetch('/api/admin/programs' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const result = await response.json()
  if (!response.ok) throw new Error(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
  return result
}

/** Datetime-local in Korean time, a week from now. */
function weekLater() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })
    .format(Date.now() + 7 * 86_400_000).replace(' ', 'T')
}

export function CreateInviteForm({ programs }: { programs: ProgramOption[] }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [made, setMade] = useState<{ code: string; link: string } | null>(null)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = new FormData(event.currentTarget)
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      const result = await send('/' + input.get('program') + '/invites', 'POST', {
        id: key.current, maxUses: Number(input.get('maxUses')), expiresAt: input.get('expiresAt') + ':00+09:00' })
      key.current = null
      setMade({ code: result.code, link: location.origin + '/account/join#' + result.code })
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  if (!programs.length) return <p>먼저 프로그램을 등록하세요.</p>
  return <>
    <form className="review-form operator-form" onSubmit={create}>
      <label>프로그램<select name="program" required>{programs.map(program =>
        <option key={program.id} value={program.id}>{programLabel(program)}</option>)}</select></label>
      <label>사용 인원<input name="maxUses" type="number" required min={1} max={1000} defaultValue={30} /></label>
      <label>만료 시각(한국 시간)<input name="expiresAt" type="datetime-local" required defaultValue={weekLater()} /></label>
      <button type="submit" disabled={busy}>초대 코드 만들기</button>
      {message && <p role="status">{message}</p>}
    </form>
    {made && <div role="status">
      <p>이 코드는 지금 한 번만 보입니다. 참가자에게 코드나 주소를 보내세요.</p>
      <p><strong className="recovery-code">{made.code}</strong></p>
      <p><code className="recovery-code">{made.link}</code></p>
    </div>}
  </>
}

export function RevokeInviteForm({ program, invite }: { program: string; invite: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function revoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await send('/' + program + '/invites/' + invite, 'DELETE', { reason: new FormData(event.currentTarget).get('reason') })
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return <details><summary>코드 취소</summary>
    <form className="review-form operator-form" onSubmit={revoke}>
      <label>취소 사유<textarea name="reason" required maxLength={500} rows={2} /></label>
      <button type="submit" className="secondary" disabled={busy}>코드 취소</button>
      {message && <p role="status">{message}</p>}
    </form>
  </details>
}
