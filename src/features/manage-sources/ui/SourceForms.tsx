'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { programLabel, type ProgramOption } from '@/entities/program/contract'
import type { CandidateRow } from '../contract'

const errors: Record<string, string> = {
  INVALID_SOURCE: '데이터셋과 지역, 파일 이름(영문·숫자·._-)을 확인하세요.',
  BODY_TOO_LARGE: '1MB가 넘는 파일은 받지 않습니다. 광주시 행만 저장한 파일을 올리세요.',
  SOURCE_NOT_UTF8: 'UTF-8 JSON 파일이 아닙니다.',
  SOURCE_NOT_ZIP: 'ZIP 파일을 읽지 못했습니다. 공공데이터포털에서 받은 파일을 그대로 올리세요.',
  SOURCE_NOT_ONE_LAYER: 'ZIP 안에 도형(.shp), 속성(.dbf), 좌표계(.prj) 파일이 하나씩 있어야 합니다.',
  SOURCE_UNKNOWN_PROJECTION: '좌표계가 Korea 2000 중부원점(EPSG:5186)이 아닙니다.',
  SOURCE_BROKEN_SHAPEFILE: '공간정보 파일이 손상돼 읽지 못했습니다. 공공데이터포털에서 다시 받아 올리세요.',
  SOURCE_SHRUNK: '직전 판본보다 후보가 절반 넘게 줄어 저장하지 않았습니다. 파일이 잘렸는지 확인하세요.',
  SOURCE_NOT_JSON: 'JSON 파일이 아닙니다.',
  SOURCE_NOT_ROWS: '행 목록(JSON 배열이나 머리 행이 있는 CSV)을 읽지 못했습니다.',
  SOURCE_MISSING_COLUMNS: '고른 데이터셋의 필수 열이 없습니다. 데이터셋 번호를 확인하세요.',
  SOURCE_NO_CANDIDATES: '광주시에서 쓸 수 있는 행이 없어 저장하지 않았습니다.',
  SOURCE_CHANGED: '같은 요청이 다른 파일로 저장돼 있습니다. 새로고침한 뒤 다시 올리세요.',
  SOURCE_OPERATOR_REQUIRED: '장소 관리 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  INVALID_SOURCE_DECISION: '찍을 것, 확인 근거, 사유를 확인하세요.',
  CANDIDATE_DECIDED: '이미 결정한 후보입니다. 새로고침하세요.',
  CANDIDATE_ALREADY_PUBLISHED: '같은 원본 번호의 장소를 이미 공개했습니다.',
  PLACE_ALREADY_PUBLIC: '같은 이름의 공개 장소가 100m 안에 있습니다. 기존 장소를 고치거나 이 후보를 제외하세요.',
  NO_SECOND_SOURCE: '다른 자료에 같은 종류·이름의 후보가 15m 안에 없습니다. 현장에서 확인했으면 현장 확인으로 승인하세요.',
  INVALID_DRAFT_INPUT: '프로그램, 제목, 장소를 확인하세요.',
  QUEST_OPERATOR_REQUIRED: '퀘스트 편집 권한이 없습니다.',
  CANDIDATE_NOT_PUBLIC: '고른 장소 가운데 공개 중이 아닌 곳이 있습니다. 새로고침하세요.',
  CANDIDATE_AREAS_DIFFER: '지역이 다른 장소는 한 코스에 넣을 수 없습니다.',
  DRAFT_CREATE_CONFLICT: '같은 요청이 다른 내용으로 저장돼 있습니다. 새로고침한 뒤 다시 만드세요.',
  NOT_FOUND: '프로그램이나 후보를 찾지 못했습니다.',
}

async function send(path: string, init: RequestInit) {
  const response = await fetch(path, init)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(errors[data.code] ?? '저장 결과를 확인하지 못했습니다.')
  return { status: response.status, data }
}

const message = (error: unknown) => error instanceof Error ? error.message : '저장 결과를 확인하지 못했습니다.'

export function SourceUploadForm({ datasets, areas }: { datasets: { id: string; title: string }[]; areas: string[] }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const file = form.get('file')
    if (!(file instanceof File) || !file.size) return setStatus('파일을 고르세요.')
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setStatus('')
    try {
      const query = new URLSearchParams({ id: key.current, dataset: String(form.get('dataset')), area: String(form.get('area')), name: file.name })
      const { status: code, data } = await send('/api/admin/sources?' + query, {
        method: 'POST', body: await file.arrayBuffer(),
        headers: { 'Content-Type': /\.json$/iu.test(file.name) ? 'application/json' : /\.csv$/iu.test(file.name) ? 'text/csv' : 'application/zip' },
      })
      key.current = null
      router.push('/admin/sources/' + data.snapshotId + (code === 200 ? '?same=1' : ''))
    } catch (error) {
      key.current = null
      setStatus(message(error))
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={upload}>
    <label>데이터셋<select name="dataset" required>{datasets.map(dataset =>
      <option key={dataset.id} value={dataset.id}>{dataset.title} ({dataset.id})</option>)}</select></label>
    <label>지역<select name="area" required>{areas.map(area => <option key={area}>{area}</option>)}</select></label>
    <label>파일(JSON·ZIP·CSV, 1MB 이하)<input name="file" type="file" accept=".json,.zip,.bin,.csv,application/json,application/zip,text/csv" required /></label>
    <button type="submit" disabled={busy}>{busy ? '올리는 중' : '파일 올리기'}</button>
    {status && <p role="status">{status}</p>}
  </form>
}

export function CandidateDecisionForm({ id, version, labels, canConfirm, canPublish }: { id: string; version: number; labels: string[]; canConfirm: boolean; canPublish: boolean }) {
  const router = useRouter()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function decide(event: FormEvent<HTMLFormElement>, decision: 'published' | 'rejected') {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setStatus('')
    try {
      const body = decision === 'published'
        ? { version, decision, basis: form.get('basis'), label: form.get('label'), reason: form.get('reason') }
        : { version, decision, reason: form.get('reason') }
      await send('/api/admin/source-candidates/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      router.refresh()
    } catch (error) {
      setStatus(message(error))
    } finally {
      setBusy(false)
    }
  }

  return <>
    {canPublish && <form className="review-form operator-form" onSubmit={event => decide(event, 'published')}>
      <h2>승인하고 공개</h2>
      <fieldset className="mission-fields">
        <legend>찍을 것</legend>
        {labels.map((label, index) => <label className="check" key={label}>
          <input type="radio" name="label" value={label} required defaultChecked={index === 0} />{label}</label>)}
      </fieldset>
      <fieldset className="mission-fields">
        <legend>확인 근거</legend>
        <label className="check"><input type="radio" name="basis" value="second_source" required disabled={!canConfirm} defaultChecked={canConfirm} />다른 자료에 같은 종류·이름이 15m 안에 있음</label>
        <label className="check"><input type="radio" name="basis" value="field_check" defaultChecked={!canConfirm} />현장에서 찍을 것과 길을 확인함</label>
      </fieldset>
      <label>사유<textarea name="reason" required maxLength={300} placeholder="예: 12월 5일 현장에서 정자와 입구를 확인함" /></label>
      <button type="submit" disabled={busy}>승인하고 공개</button>
    </form>}
    <form className="review-form operator-form" onSubmit={event => decide(event, 'rejected')}>
      <h2>제외</h2>
      <label>사유<textarea name="reason" required maxLength={300} placeholder="예: 공사 중이라 들어갈 수 없음" /></label>
      <button type="submit" className="secondary" disabled={busy}>후보 제외</button>
    </form>
    {status && <p role="status">{status}</p>}
  </>
}

export function DraftFromCandidatesForm({ candidates, programs }: { candidates: Pick<CandidateRow, 'id' | 'name'>[]; programs: ProgramOption[] }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const toggle = (id: string) => setPicked(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!picked.length) return setStatus('장소를 고르세요.')
    const form = new FormData(event.currentTarget)
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setStatus('')
    try {
      const { data } = await send('/api/admin/source-candidates/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: key.current, programId: form.get('program'), title: form.get('title'), candidates: picked }) })
      key.current = null
      router.push('/admin/quests/' + data.draftId)
    } catch (error) {
      key.current = null
      setStatus(message(error))
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={create}>
    <fieldset className="mission-fields">
      <legend>누르는 순서가 미션 순서입니다</legend>
      {candidates.map(candidate => <label className="check" key={candidate.id}>
        <input type="checkbox" checked={picked.includes(candidate.id)} onChange={() => toggle(candidate.id)} />
        {picked.includes(candidate.id) ? `${picked.indexOf(candidate.id) + 1}. ` : ''}{candidate.name}</label>)}
    </fieldset>
    <label>프로그램<select name="program" required>{programs.map(program =>
      <option key={program.id} value={program.id}>{programLabel(program)}</option>)}</select></label>
    <label>코스 제목<input name="title" required maxLength={120} /></label>
    <button type="submit" disabled={busy || !programs.length}>코스 초안 만들기</button>
    {!programs.length && <p role="status">프로그램이 없습니다. 게시자가 먼저 프로그램을 등록해야 합니다.</p>}
    {status && <p role="status">{status}</p>}
  </form>
}
