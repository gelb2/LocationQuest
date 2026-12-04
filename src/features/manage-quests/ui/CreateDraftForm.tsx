'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'
import type { QuestDraft } from '../contract'

export function CreateDraftForm({ programs, areas }: { programs: { id: string }[]; areas: { code: string }[] }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      const draft = await questAdminRequest<QuestDraft>('quest-drafts', 'POST', { id: key.current,
        programId: data.get('program'), areaCode: data.get('area'), title: data.get('title') })
      router.push('/admin/quests/' + draft.id)
    } catch (error) {
      setMessage(questAdminMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (!programs.length || !areas.length) return <p>등록된 프로그램과 공개 장소가 필요합니다.</p>
  return <form className="review-form operator-form" onSubmit={submit}>
    <label>코스 이름<input required maxLength={120} name="title" /></label>
    <label>프로그램<select required name="program">{programs.map(program =>
      <option key={program.id} value={program.id}>{program.id}</option>)}</select></label>
    <label>지역<select required name="area">{areas.map(area => <option key={area.code}>{area.code}</option>)}</select></label>
    <button type="submit" disabled={busy}>초안 만들기</button>
    {message && <p role="status">{message}</p>}
  </form>
}
