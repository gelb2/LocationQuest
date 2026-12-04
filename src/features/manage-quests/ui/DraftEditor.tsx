'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { durationLabel } from '@/shared/ui/quest-time'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'
import type { DraftMission, EditorialPlace, QuestDraft, QuestPreview } from '../contract'
import { MissionFields } from './MissionFields'

const vacant: DraftMission = { kind: 'entrance-sign', placeId: '', placeVersionId: '', entranceId: '', durationSeconds: 300 }

export function DraftEditor({ draft, places, canEdit, canPublish }: { draft: QuestDraft; places: EditorialPlace[];
  canEdit: boolean; canPublish: boolean }) {
  const router = useRouter()
  const [saved, setSaved] = useState(draft)
  const [title, setTitle] = useState(draft.title)
  const [missions, setMissions] = useState(draft.missions)
  const [preview, setPreview] = useState<QuestPreview>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const endpoint = 'quest-drafts/' + draft.id
  const dirty = title !== saved.title || JSON.stringify(missions) !== JSON.stringify(saved.missions)

  async function work(action: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (error) {
      setMessage(questAdminMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await work(async () => {
      const current = await questAdminRequest<QuestDraft>(endpoint, 'PATCH', { title, missions, revision: saved.revision })
      setSaved(current)
      setTitle(current.title)
      setMissions(current.missions)
      setPreview(undefined)
      setMessage('초안을 저장했습니다.')
    })
  }

  async function publish() {
    if (!preview || dirty) return
    await work(async () => {
      await questAdminRequest(endpoint + '/publish', 'POST', { revision: preview.revision, digest: preview.digest })
      router.push('/admin/quests')
    })
  }

  async function archive() {
    await work(async () => {
      await questAdminRequest(endpoint, 'DELETE', { revision: saved.revision })
      router.push('/admin/quests')
    })
  }

  return <div className="quest-workspace">
    <section aria-label="코스 편집">
      {canEdit ? <form className="review-form operator-form" onSubmit={save}>
        <label>코스 이름<input value={title} required maxLength={120} onChange={event => setTitle(event.target.value)} /></label>
        {missions.map((mission, index) => <MissionFields key={index} mission={mission} number={index + 1} places={places}
          onChange={value => setMissions(missions.map((existing, position) => position === index ? value : existing))}
          onRemove={() => setMissions(missions.filter((_, position) => position !== index))} />)}
        <div className="operator-actions">
          <button className="secondary" type="button" disabled={busy || missions.length >= 50}
            onClick={() => setMissions([...missions, vacant])}>미션 추가</button>
          <button type="submit" disabled={busy || !dirty}>초안 저장</button>
        </div>
      </form> : <p>초안의 미션 {missions.length}개</p>}
    </section>
    <section className="quest-preview" aria-label="게시 검수">
      <h2>게시 검수</h2>
      <p>저장 판본 {saved.revision} · 미션 {saved.missions.length}개</p>
      <button className="secondary" type="button" disabled={busy || dirty || !saved.missions.length}
        onClick={() => work(async () => {
          setPreview(undefined)
          setPreview(await questAdminRequest<QuestPreview>(endpoint + '/preview'))
        })}>미리보기</button>
      {preview && !dirty && <><h3>코스 판본 {preview.edition}</h3>
        <ol>{preview.missions.map((mission, index) => <li key={index}>
          <strong>{mission.place} · {mission.entrance}</strong>
          <p>{mission.action} · {durationLabel(mission.durationSeconds)}</p>
        </li>)}</ol>
        {canPublish && <button type="button" disabled={busy} onClick={publish}>검수한 코스 게시</button>}
      </>}
      {canEdit && <details className="operator-archive">
        <summary>초안 폐기</summary>
        <button className="secondary" type="button" disabled={busy} onClick={archive}>이 초안 폐기</button>
      </details>}
      {message && <p role="status">{message}</p>}
    </section>
  </div>
}
