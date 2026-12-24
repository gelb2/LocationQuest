'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { forgetInput, forgetOthers, keepInput, keptKey, readKept } from '@/shared/ui/kept-input'
import { durationLabel } from '@/shared/ui/quest-time'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'
import type { DraftMission, EditorialPlace, QuestDraft, QuestPreview } from '../contract'
import { MissionFields } from './MissionFields'
import { RuleCandidates } from './RuleCandidates'

const vacant: DraftMission = { kind: 'entrance-sign', placeId: '', placeVersionId: '', entranceId: '', durationSeconds: 300 }

type Kept = { savedAt: number; value: { title: string; missions: DraftMission[] } }

export function DraftEditor({ draft, places, canEdit, canPublish, owner }: { draft: QuestDraft; places: EditorialPlace[];
  canEdit: boolean; canPublish: boolean; owner: string }) {
  const router = useRouter()
  const [saved, setSaved] = useState(draft)
  const [title, setTitle] = useState(draft.title)
  const [missions, setMissions] = useState(draft.missions)
  const [preview, setPreview] = useState<QuestPreview>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [offer, setOffer] = useState<Kept>()
  const endpoint = 'quest-drafts/' + draft.id
  const thing = 'draft:' + draft.id

  useEffect(() => {
    const key = keptKey(owner, thing, String(draft.revision))
    forgetOthers(owner, thing, key)
    setOffer(readKept<Kept['value']>(key))
  }, [owner, thing, draft.revision])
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

  /** The mission at this place changes places with the next one. */
  const swap = (index: number) => setMissions(missions.map((mission, position) => position === index ? missions[index + 1] : position === index + 1 ? missions[index] : mission))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const key = keptKey(owner, thing, String(saved.revision))
    await work(async () => {
      let current
      try {
        current = await questAdminRequest<QuestDraft>(endpoint, 'PATCH', { title, missions, revision: saved.revision })
      } catch (error) {
        keepInput(key, { title, missions })
        throw error
      }
      forgetInput(key)
      setOffer(undefined)
      setSaved(current)
      setTitle(current.title)
      setMissions(current.missions)
      setPreview(undefined)
      setMessage('초안을 저장했습니다.')
      router.refresh() // The checklist above and the revisions below read the saved revision again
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
      {canEdit && offer && <div role="status" className="state">
        <p>{`저장하지 못한 입력이 이 탭에 있습니다(${new Date(offer.savedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' })}).`}</p>
        <div className="operator-actions">
          <button type="button" className="secondary" onClick={() => { setTitle(offer.value.title); setMissions(offer.value.missions); setOffer(undefined) }}>입력 복원</button>
          <button type="button" className="secondary" onClick={() => { forgetInput(keptKey(owner, thing, String(saved.revision))); setOffer(undefined) }}>버리기</button>
        </div>
      </div>}
      {canEdit ? <form className="review-form operator-form" onSubmit={save}>
        <label>코스 이름<input value={title} required maxLength={120} onChange={event => setTitle(event.target.value)} /></label>
        {missions.map((mission, index) => <MissionFields key={index} mission={mission} number={index + 1} places={places}
          onChange={value => setMissions(missions.map((existing, position) => position === index ? value : existing))}
          onMove={{ up: index > 0 ? () => swap(index - 1) : undefined, down: index < missions.length - 1 ? () => swap(index) : undefined }}
          onRemove={() => setMissions(missions.filter((_, position) => position !== index))} />)}
        <div className="operator-actions">
          <button className="secondary" type="button" disabled={busy || missions.length >= 50}
            onClick={() => setMissions([...missions, vacant])}>미션 추가</button>
          <button type="submit" disabled={busy || !dirty}>초안 저장</button>
        </div>
      </form> : <p>초안의 미션 {missions.length}개</p>}
      {canEdit && <RuleCandidates draftId={draft.id} places={places} disabled={busy || missions.length >= 50}
        onAdd={mission => setMissions(current => [...current, mission])} />}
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
