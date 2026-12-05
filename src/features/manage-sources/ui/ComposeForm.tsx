'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { programLabel, type ProgramOption } from '@/entities/program/contract'

interface Stop { placeId: string; name: string; kind: string; walkMeters: number; durationSeconds: number }
interface Preview { stops: Stop[]; minutes: number; difficulty: string; left: { kind: number; stops: number; time: number }; digest: string }

const errors: Record<string, string> = {
  INVALID_COMPOSITION: '지역, 시간 예산(15~240분), 정류장 비율을 확인하세요.',
  INVALID_DRAFT_INPUT: '프로그램과 제목을 확인하세요.',
  COMPOSITION_CHANGED: '미리 본 뒤 장소가 바뀌었습니다. 다시 미리 보세요.',
  EMPTY_COMPOSITION: '조건에 맞는 장소가 없어 코스를 만들지 못했습니다. 종류나 시간을 넓히세요.',
  QUEST_OPERATOR_REQUIRED: '퀘스트 편집자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
}

const kst = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now())

export function ComposeForm({ areas, programs }: { areas: { code: string; kinds: string[]; places: number }[]; programs: ProgramOption[] }) {
  const router = useRouter()
  const key = useRef<string | null>(null)
  const [area, setArea] = useState(areas[0]?.code ?? '')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [asked, setAsked] = useState<Record<string, unknown> | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function send(path: string, body: object) {
    const response = await fetch('/api/admin/sources/compose' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const result = await response.json()
    if (!response.ok) throw new Error(errors[result.code] ?? '결과를 확인하지 못했습니다. 다시 시도하세요.')
    return result
  }

  async function look(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = new FormData(event.currentTarget)
    const request = { areaCode: area, minutes: Number(input.get('minutes')), kinds: input.getAll('kind'), stopShare: Number(input.get('stopShare')), seed: String(input.get('seed')) }
    setBusy(true)
    setMessage('')
    try {
      setPreview(await send('', request))
      setAsked(request)
      key.current = null
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preview || !asked) return
    const input = new FormData(event.currentTarget)
    key.current ??= crypto.randomUUID()
    setBusy(true)
    setMessage('')
    try {
      const result = await send('/draft', { ...asked, digest: preview.digest, id: key.current, programId: input.get('program'), title: input.get('title') })
      router.push('/admin/quests/' + result.draftId)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '결과를 확인하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  const kinds = areas.find(entry => entry.code === area)?.kinds ?? []
  return <>
    <form id="compose-course" className="review-form operator-form" onSubmit={look}>
      <label>지역<select name="area" value={area} onChange={event => { setArea(event.target.value); setPreview(null) }}>
        {areas.map(entry => <option key={entry.code} value={entry.code}>{`${entry.code} · 공개 장소 ${entry.places}곳`}</option>)}</select></label>
      <label>시간 예산(분)<input name="minutes" type="number" required min={15} max={240} defaultValue={60} /></label>
      <label>정류장 비율<select name="stopShare" defaultValue="0.5">
        <option value="0">넣지 않음</option><option value="0.25">4곳 가운데 1곳까지</option><option value="0.5">절반까지</option></select></label>
      <label>씨앗(같은 씨앗이면 같은 코스)<input name="seed" required maxLength={40} pattern="[A-Za-z0-9_\-]+" defaultValue={kst()} /></label>
    </form>
    {/* Outside the form's full-width labels, so the kinds wrap; they still belong to the form. */}
    <div className="tries"><fieldset>
      <legend>장소 종류(고르지 않으면 모두)</legend>
      <div key={area}>{kinds.map(kind => <label key={kind}><input form="compose-course" name="kind" type="checkbox" value={kind} />{kind}</label>)}</div>
    </fieldset></div>
    <div className="review-form"><button type="submit" form="compose-course" disabled={busy || !area}>코스 미리 보기</button></div>
    {message && <p role="status">{message}</p>}
    {preview && <>
      <h2>{`${preview.stops.length}곳 · 예상 ${preview.minutes}분 · ${preview.difficulty}`}</h2>
      {preview.stops.length ? <ol className="operator-history">{preview.stops.map((stop, index) => <li key={stop.placeId}>
        <span>{`${stop.name} · ${stop.kind}`}</span>
        <div>{index ? `앞 장소에서 ${stop.walkMeters.toLocaleString('ko-KR')}m` : '첫 장소'}{` · 제한 시간 ${Math.round(stop.durationSeconds / 60)}분`}</div>
      </li>)}</ol> : <p>조건에 맞는 장소가 없습니다.</p>}
      <p>{[preview.left.kind > 0 && `종류가 달라 뺀 장소 ${preview.left.kind}곳`, preview.left.time > 0 && '다음 장소까지 가면 시간 예산을 넘어 멈춤'].filter(Boolean).join(' · ')}</p>
      {preview.stops.length > 0 && (programs.length ? <form className="review-form operator-form" onSubmit={save}>
        <label>프로그램<select name="program" required>{programs.map(program => <option key={program.id} value={program.id}>{programLabel(program)}</option>)}</select></label>
        <label>코스 제목<input name="title" required maxLength={120} /></label>
        <button type="submit" disabled={busy}>이 코스로 초안 만들기</button>
      </form> : <p>먼저 게시자가 프로그램을 등록해야 초안을 만들 수 있습니다.</p>)}
    </>}
  </>
}
