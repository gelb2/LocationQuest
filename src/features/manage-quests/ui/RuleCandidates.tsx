'use client'
// 정본: [규칙 미션 후보](../../../../SOURCE-PIPELINE-CANON.md#규칙-미션-후보)
import { useState } from 'react'
import { durationLabel } from '@/shared/ui/quest-time'
import { questAdminMessage, questAdminRequest } from '../api/admin-quests'
import { templateLabel, type DraftMission, type EditorialPlace, type MissionCandidate, type MissionCandidates } from '../contract'

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const key = (candidate: MissionCandidate) => [candidate.mission.placeId, candidate.templateId, candidate.mission.featureId ?? candidate.mission.entranceId].join(':')

/** Chosen places in order, the rules' candidates for each, and a button that puts one into the draft. */
export function RuleCandidates({ draftId, places, onAdd, disabled }: { draftId: string; places: EditorialPlace[];
  onAdd: (mission: DraftMission) => void; disabled: boolean }) {
  const [wanted, setWanted] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [seed, setSeed] = useState(today)
  const [result, setResult] = useState<MissionCandidates>()
  const [added, setAdded] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const name = (id: string) => places.find(place => place.id === id)?.name ?? id
  const matches = wanted.trim() ? places.filter(place => place.name.includes(wanted.trim()) && !chosen.includes(place.id)).slice(0, 8) : []

  async function load() {
    setBusy(true)
    setMessage('')
    try {
      setResult(await questAdminRequest<MissionCandidates>(`quest-drafts/${draftId}/candidates`, 'POST', { placeIds: chosen, seed }))
    } catch (error) {
      setMessage(questAdminMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <details className="rule-candidates">
    <summary>규칙으로 미션 후보 만들기</summary>
    <label className="filter">장소 찾기<input type="search" value={wanted} onChange={event => setWanted(event.target.value)} /></label>
    {matches.length > 0 && <ul className="operator-list">{matches.map(place => <li key={place.id} className="operator-actions">
      <span>{place.name}</span>
      <button className="secondary" type="button" disabled={chosen.length >= 10} onClick={() => { setChosen([...chosen, place.id]); setWanted('') }}>고르기</button>
    </li>)}</ul>}
    {chosen.length > 0 && <ol className="operator-list">{chosen.map(id => <li key={id} className="operator-actions">
      <span>{name(id)}</span>
      <button className="secondary" type="button" onClick={() => setChosen(chosen.filter(other => other !== id))}>빼기</button>
    </li>)}</ol>}
    <form className="review-form operator-form" onSubmit={event => { event.preventDefault(); load() }}>
      <label>씨앗<input value={seed} maxLength={40} onChange={event => setSeed(event.target.value)} /></label>
      <button className="secondary" type="submit" disabled={busy || !chosen.length}>후보 보기</button>
      {message && <p role="status">{message}</p>}
    </form>
    {result?.places.map(place => <section key={place.placeId} aria-label={(place.name ?? '장소') + ' 후보'}>
      <h3>{place.name ?? '찾지 못한 장소'}</h3>
      {place.reason && <p>{place.reason}</p>}
      {place.candidates.length > 0 && <ul className="operator-list">{place.candidates.map(candidate => <li key={key(candidate)}>
        <strong>{candidate.action}</strong>
        <div>{[templateLabel[candidate.templateId] ?? candidate.templateId, candidate.feature && `${candidate.feature.value} · ${candidate.feature.status}`,
          '제한 시간 ' + durationLabel(candidate.mission.durationSeconds)].filter(Boolean).join(' · ')}</div>
        {candidate.feature?.sources.map(file => <div key={file.record}>{`${file.title} · ${file.record} · SHA-256 ${file.sha256.slice(0, 12)}`}</div>)}
        <button className="secondary" type="button" disabled={disabled || added.includes(key(candidate))}
          onClick={() => { onAdd(candidate.mission); setAdded([...added, key(candidate)]) }}>{added.includes(key(candidate)) ? '넣음' : '미션으로 넣기'}</button>
      </li>)}</ul>}
      {place.unchecked.length > 0 && <p>{'후보에서 뺀 특징: ' + place.unchecked.map(row =>
        `${templateLabel[row.templateId] ?? row.templateId} ${row.value}(${row.reason === '현장 확인 전' ? row.status + ' · 현장 확인 전' : row.reason})`).join(', ')}</p>}
    </section>)}
  </details>
}
