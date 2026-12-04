'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { programLabel, type ProgramOption } from '@/entities/program/contract'

const errors: Record<string, string> = {
  INVALID_PROGRAM: '프로그램 이름과 참가자 닉네임을 확인하세요.',
  INVALID_ID: '계정 ID를 확인하세요.',
  NOT_FOUND: '등록된 계정과 프로그램을 확인하세요.',
  PROGRAM_OPERATOR_REQUIRED: '이 작업을 할 운영 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  PROGRAM_CHANGED: '프로그램 목록을 다시 확인하세요.',
}

async function postProgram(path: string, fields: Record<string, FormDataEntryValue | boolean | null>) {
  const response = await fetch('/api/admin/programs' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(errors[data.code] ?? '저장 결과를 확인하지 못했습니다.')
  return response.status
}

export function CreateProgramForm() {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      await postProgram('', { id: key.current, name: new FormData(form).get('name'),
        openJoin: new FormData(form).has('openJoin') })
      form.reset()
      key.current = null
      setMessage('프로그램을 등록했습니다.')
      router.refresh()
    } catch (error) {
      const text = error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.'
      if (text === errors.PROGRAM_CHANGED) {
        key.current = null
        router.refresh()
      }
      setMessage(text)
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={save}>
    <label>프로그램 이름<input name="name" required maxLength={120} /></label>
    <label className="check"><input name="openJoin" type="checkbox" /> 누구나 참가</label>
    <button type="submit" disabled={busy}>프로그램 등록</button>
    {message && <p role="status">{message}</p>}
  </form>
}

export function RegisterParticipantForm({ programs }: { programs: ProgramOption[] }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const input = new FormData(form)
    setBusy(true)
    setMessage('')
    try {
      const result = await postProgram('/' + input.get('program') + '/participants', { accountId: input.get('account') })
      form.reset()
      setMessage(result === 201 ? '참가자를 등록했습니다.' : '이미 등록된 참가자입니다.')
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  if (!programs.length) return <p>먼저 프로그램을 등록하세요.</p>
  return <form className="review-form operator-form" onSubmit={register}>
    <label>프로그램<select name="program" required>{programs.map(program =>
      <option key={program.id} value={program.id}>{programLabel(program)}</option>)}</select></label>
    <label>참가자 닉네임<input name="account" required maxLength={36} /></label>
    <button type="submit" disabled={busy}>참가자 등록</button>
    {message && <p role="status">{message}</p>}
  </form>
}
