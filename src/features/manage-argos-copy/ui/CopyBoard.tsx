'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { limits, statusLabel, type Status } from '@/shared/argos-copy/contract.mjs'
import { forgetInput, forgetOthers, keepInput, keptKey, readKept } from '@/shared/ui/kept-input'
import type { BulkChange, CopyKind, CopyList, CopyVersion, ImportResult, ListedItem, RowError } from '../contract'
import { call, codeMessage, failed, post, readHistory, sendCopy } from './copy-request'
import type { Choice } from './Picker'

const originLabel: Record<CopyVersion['origin'], string> = { operator: '직접 저장', upload: '올리기', approve: '목록에서 바꿈', restore: '되돌리기' }
const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const clock = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', timeStyle: 'short' })
const pageSize = 50

export const choicesOf = (labels: Record<string, string>): Choice[] => Object.entries(labels).map(([value, label]) => ({ value, label }))
export const statusChoices = choicesOf(statusLabel)
export const anyChoice = (label: string): Choice => ({ value: '', label })

/** 목록의 켜짐 고르기. 더했다가 지운 문구는 '지운 문구'에서만 보인다. */
export const stateChoices = [anyChoice('모두'), { value: 'on', label: '켜짐' }, { value: 'off', label: '꺼짐' }, { value: 'deleted', label: '지운 문구' }]
export function inState(row: { isDefault: boolean; item: { enabled: boolean; deleted: boolean } }, state: string) {
  const { enabled, deleted } = row.item
  if (state === 'deleted') return deleted
  return state ? !deleted && enabled === (state === 'on') : row.isDefault || !deleted
}

/** 대기인 문구 밑에 적는, 지금 게임에 나가는 글. */
function liveLine<Kind extends CopyKind>({ live }: ListedItem<Kind>, line: (item: ListedItem<Kind>['item']) => string) {
  if (!live || live.item.deleted || !live.item.enabled) return '게임에는 나가지 않습니다.'
  return `게임에 나가는 글(${live.version ? `${live.version}번 판본` : '저장소 문구'}): ${line(live.item)}`
}

type Kept = { version: number; isDefault: boolean; id: string; item: { deleted: boolean } }

/**
 * 고치는 중인 글과 적기 시작한 판본. 적은 글은 이 탭에 남아서 다른 줄을 열거나 닫거나 거르기를 바꿔도 다시 열면 복원할 수 있다.
 * `make` 는 목록의 한 줄(새 문구면 null)로 입력 칸의 값을 만들고, `revive` 는 이 탭에 남긴 값을 되살린다.
 */
export function useDraft<Row extends Kept & { status: Status }, Draft>(owner: string, kind: CopyKind, row: Row | null, make: (row: Row | null) => Draft,
  revive: (value: Draft) => Draft = value => value) {
  const thing = `copy:${row?.id ?? 'new-' + kind}`
  const [draft, setDraft] = useState(() => make(row))
  const [base, setBase] = useState(row?.version ?? 0)
  const key = keptKey(owner, thing, String(base))
  const [offer, setOffer] = useState(() => {
    forgetOthers(owner, thing, key)
    return readKept<Draft>(key)
  })
  const untouched = useRef(draft)
  useEffect(() => { if (draft !== untouched.current) keepInput(key, draft) }, [draft, key])
  return {
    draft, setDraft, base, offer,
    restore() { if (offer) setDraft(revive(offer.value)); setOffer(undefined) },
    /** 저장했거나 버린 글은 이 탭에서 지운다. */
    forget() { forgetInput(key); setOffer(undefined) },
    /** 다른 곳에서 먼저 저장한 판본 위에 이어 적는다. */
    rebase(version: number) { forgetInput(key); setBase(version) },
    /** 적던 글을 버리고 먼저 저장된 글로 바꾼다. */
    take(version: CopyVersion) {
      if (!row) return
      forgetInput(key)
      setDraft(untouched.current = make({ ...row, version: version.version, status: version.status, item: version.item }))
    },
  }
}

/** 저장, 지우기, 저장소 문구로 되돌리기의 요청과 단추, 고친 기록. 입력 칸은 부르는 쪽이 그린다. */
export function CopyForm({ kind, row, item, status, kept, summary, fixed, onDone, onClose, children }: {
  kind: CopyKind; row: Kept | null; item: () => Record<string, unknown>; status: Status; summary: (version: CopyVersion) => string; fixed?: boolean
  kept: Pick<ReturnType<typeof useDraft>, 'base' | 'restore' | 'forget' | 'rebase' | 'take'> & { offer?: { savedAt: number } }
  onDone: (message: string) => void; onClose: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [wrong, setWrong] = useState<string[]>([])
  const [newer, setNewer] = useState<CopyVersion>()

  function finish(text: string) {
    kept.forget()
    onDone(text)
  }
  async function send(value: Record<string, unknown>, done: string) {
    setBusy(true)
    setMessage('')
    setWrong([])
    const sent = await sendCopy(row, kind, kept.base, value)
    setBusy(false)
    if ('id' in sent) return finish(done.replace('%', sent.id))
    setWrong(sent.errors)
    setMessage(sent.message)
    if (!sent.newer) return
    setNewer(sent.newer)
    kept.rebase(sent.newer.version)
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void send({ status, item: { ...item(), deleted: false } }, '%를 저장했습니다.')
  }
  function take(version: CopyVersion) {
    kept.take(version)
    setNewer(undefined)
    setMessage('')
  }

  return <form className="argos-editor" onSubmit={save}>
    {kept.offer && <div className="argos-newer" role="status">
      <p>{`저장하지 않은 글이 이 탭에 있습니다(${clock.format(new Date(kept.offer.savedAt))}).`}</p>
      <div className="operator-actions">
        <button type="button" onClick={kept.restore}>입력 복원</button>
        <button type="button" onClick={kept.forget}>버리기</button>
      </div>
    </div>}
    {children}
    {status === 'pending' && <p className="argos-note">대기로 저장한 글은 승인할 때까지 게임에 나가지 않습니다. 전에 승인한 글은 그대로 나갑니다. 게임에서 빼려면 끄거나 지우세요.</p>}
    {newer && <div className="argos-newer">
      <strong>{`먼저 저장된 글 · ${newer.version}번 · ${statusLabel[newer.status]}${newer.item.deleted ? ' · 지움' : newer.item.enabled ? '' : ' · 꺼짐'}`}</strong>
      <span>{`${kst.format(new Date(newer.createdAt))} · ${newer.actorName ?? '이름 없음'}`}</span>
      <p>{summary(newer)}</p>
      <button type="button" onClick={() => take(newer)}>적은 글을 버리고 이 글로 바꾸기</button>
    </div>}
    {wrong.length > 0 && <ul className="argos-errors" role="alert">{wrong.map(line => <li key={line}>{line}</li>)}</ul>}
    <div className="operator-actions">
      <button type="submit" className="argos-primary" disabled={busy}>{row?.item.deleted ? '되살려 저장' : '저장'}</button>
      {row && !row.item.deleted && !fixed && <button type="button" disabled={busy}
        onClick={() => void send({ remove: true }, row.isDefault ? '%를 지웠습니다. 저장소 문구로 되돌릴 수 있습니다.' : '%를 지웠습니다. 켜짐을 지운 문구로 고르면 다시 보입니다.')}>지우기</button>}
      {row?.isDefault && row.version > 0 && <button type="button" disabled={busy}
        onClick={() => void send({ reset: true }, '%를 저장소 문구로 되돌렸습니다.')}>저장소 문구로</button>}
      <button type="button" onClick={onClose}>닫기</button>
    </div>
    {message && <p role="status">{message}</p>}
    {row && <History row={row} summary={summary} onRestored={finish} />}
  </form>
}

/** 지금 글자 수와 화면에 들어가는 글자 수. 넘으면 줄일 글자 수를 알린다. */
export function Room({ text, most }: { text: string; most: number | undefined }) {
  const { length } = text.trim()
  if (!most || !length) return null
  return length > most ? <span className="argos-room" data-over="" role="status">{`지금 ${length}자입니다. ${most}자까지 들어갑니다. ${length - most}자를 줄이세요.`}</span>
    : <span className="argos-room">{`${length} / ${most}자`}</span>
}

function History({ row, summary, onRestored }: { row: Kept; summary: (version: CopyVersion) => string; onRestored: (message: string) => void }) {
  const [versions, setVersions] = useState<CopyVersion[] | null>(null)
  const [message, setMessage] = useState('')

  async function load() {
    try {
      const found = await readHistory(row.id)
      if (found.versions) setVersions(found.versions)
      else setMessage(found.message)
    } catch { setMessage('고친 기록을 읽지 못했습니다.') }
  }
  async function restore(version: number) {
    try {
      const { ok, body } = await post('/api/admin/argos-copy/restore', { id: row.id, version, baseVersion: versions?.[0].version })
      if (ok) return onRestored(`${row.id}의 ${version}번 판본을 다시 저장했습니다.`)
      if (body.code !== 'COPY_CHANGED') return setMessage(codeMessage(body))
      await load()
      setMessage('다른 곳에서 먼저 저장했습니다. 고친 기록을 새로 읽었습니다. 판본을 다시 고르세요.')
    } catch { setMessage(failed) }
  }

  if (!row.version) return <p className="argos-note">고친 기록이 없습니다.</p>
  if (!versions) return <><button type="button" onClick={load}>고친 기록 {row.version}개 보기</button>{message && <p role="status">{message}</p>}</>
  return <>
    <ol className="argos-history">{versions.map(version => <li key={version.version}>
      <strong>{`${version.version}번 · ${statusLabel[version.status]} · ${originLabel[version.origin]}`}</strong>
      <span>{`${kst.format(new Date(version.createdAt))} · ${version.actorName ?? '이름 없음'}${version.item.deleted ? ' · 지움' : version.item.enabled ? '' : ' · 꺼짐'}`}</span>
      <p>{summary(version)}</p>
      {version.version !== versions[0].version && <button type="button" onClick={() => restore(version.version)}>이 판본으로</button>}
    </li>)}</ol>
    {message && <p role="status">{message}</p>}
  </>
}

function Upload({ kind, onDone }: { kind: CopyKind; onDone: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [rows, setRows] = useState<RowError[]>([])

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, file = new FormData(form).get('file')
    if (!(file instanceof File) || !file.size) return setMessage('올릴 파일을 고르세요.')
    if (file.size > limits.uploadBytes) return setMessage(codeMessage({ code: 'BODY_TOO_LARGE' }))
    const format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json'
    setBusy(true)
    setRows([])
    setMessage('')
    try {
      const { ok, body } = await call(`/api/admin/argos-copy/import?kind=${kind}&format=${format}`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
      })
      if (ok) {
        const done = body as ImportResult
        form.reset()
        return onDone(`새 문구 ${done.added}개, 고친 문구 ${done.changed}개를 저장했습니다. 같은 문구 ${done.unchanged}개는 그대로 뒀습니다.`)
      }
      setRows(Array.isArray(body.errors) ? body.errors as RowError[] : [])
      setMessage(Array.isArray(body.errors) ? '아무것도 저장하지 않았습니다. 아래 줄을 고쳐 다시 올리세요.' : codeMessage(body))
    } catch { setMessage(failed) } finally { setBusy(false) }
  }

  return <section className="argos-files">
    <h2>한꺼번에 올리고 내려받기</h2>
    <div className="operator-actions">
      <a className="argos-button" href={`/api/admin/argos-copy/export?kind=${kind}&format=json`} download>JSON 내려받기</a>
      <a className="argos-button" href={`/api/admin/argos-copy/export?kind=${kind}&format=csv`} download>CSV 내려받기</a>
    </div>
    <form className="argos-upload" onSubmit={upload}>
      <label>JSON 또는 CSV 파일 (2MB, {limits.rows}개까지)<input name="file" type="file" accept=".json,.csv,application/json,text/csv" /></label>
      <button type="submit" disabled={busy}>올리기</button>
    </form>
    {message && <p role="status">{message}</p>}
    {rows.length > 0 && <ul className="argos-errors">{rows.map(error => <li key={`${error.row}-${error.id}`}>
      {`${error.row ? `${error.row}번째 문구 ` : ''}${error.id} ${error.messages.join(' · ')}`}
    </li>)}</ul>}
  </section>
}

/** 내보내기, 거르기, 여럿 바꾸기, 목록, 올리고 내려받기. 티커 화면과 말풍선·로그 화면이 함께 쓴다. */
export function CopyBoard<Kind extends CopyKind>({ kind, data, found, search, filters, show, editor }: {
  kind: Kind; data: CopyList<Kind>; found: ListedItem<Kind>[]; search: string; filters: ReactNode
  show: (row: ListedItem<Kind>) => { meta: string; flag?: string; title?: string; line: string; pair?: ReactNode }
  editor: (row: ListedItem<Kind> | null, done: (message: string) => void, close: () => void) => ReactNode
}) {
  const router = useRouter()
  // 거르기를 바꾸면 처음 쪽부터 보인다.
  const [more, setMore] = useState({ search, count: pageSize })
  const [open, setOpen] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const shown = more.search === search ? more.count : pageSize
  const picked = data.items.filter(row => chosen.includes(row.id))
  const close = () => setOpen(null)

  function done(text: string) {
    setMessage(text)
    close()
    router.refresh()
  }
  async function bulk(change: BulkChange) {
    setBusy(true)
    setMessage('')
    try {
      const { ok, body } = await post('/api/admin/argos-copy/bulk', { change, items: picked.map(row => ({ id: row.id, baseVersion: row.version })) })
      if (ok) { setChosen([]); setMessage(`${String(body.changed)}개를 바꿨습니다.`) }
      else setMessage(codeMessage(body))
      router.refresh()
    } catch { setMessage(failed) } finally { setBusy(false) }
  }
  async function publish() {
    setBusy(true)
    setMessage('')
    try {
      const { ok, body } = await post('/api/admin/argos-copy/publish', {})
      setMessage(ok ? `${String(body.revision)}번째 내보내기를 마쳤습니다. 기본과 다른 문구 ${String(body.items)}개를 게임이 받습니다.` : codeMessage(body))
      router.refresh()
    } catch { setMessage(failed) } finally { setBusy(false) }
  }
  const changes: [BulkChange, string][] = [['approve', '승인'], ['off', '끄기'], ['on', '켜기'], ['remove', '지우기']]

  return <>
    <div className="argos-publish">
      <p>{data.release
        ? `마지막 내보내기 ${data.release.revision}번 · ${kst.format(new Date(data.release.createdAt))} · ${data.release.actorName ?? '이름 없음'} · 문구 ${data.release.itemCount}개`
        : '내보낸 적이 없습니다. 게임은 저장소 문구를 씁니다.'}
        {data.changed && <strong> 내보내지 않은 변경이 있습니다.</strong>}</p>
      <button type="button" className="argos-primary" disabled={busy || !data.changed} onClick={publish}>게임에 내보내기</button>
      {data.releases.length > 1 && <details className="argos-releases"><summary>내보낸 기록 {data.releases.length}개</summary>
        <ol>{data.releases.map(release => <li key={release.revision}>
          {`${release.revision}번 · ${kst.format(new Date(release.createdAt))} · ${release.actorName ?? '이름 없음'} · 문구 ${release.itemCount}개`}</li>)}</ol>
      </details>}
    </div>
    {message && <p role="status" className="argos-message">{message}</p>}

    <div className="argos-fields argos-filter">{filters}</div>
    <div className="operator-actions">
      <button type="button" onClick={() => setOpen(open === '' ? null : '')}>새 문구</button>
      {changes.map(([change, label]) => <button key={change} type="button" disabled={busy || !picked.length} onClick={() => bulk(change)}>{label}</button>)}
      <button type="button" disabled={!found.length} onClick={() => setChosen(found.slice(0, limits.rows).map(row => row.id))}>찾은 문구 모두 고르기</button>
      {picked.length > 0 && <button type="button" onClick={() => setChosen([])}>{picked.length}개 고름 · 풀기</button>}
    </div>
    {open === '' && editor(null, done, close)}

    <p className="argos-note">{`${data.items.length}개 가운데 ${found.length}개`}</p>
    <ul className="argos-list">{found.slice(0, shown).map(row => {
      const { meta, flag, title, line, pair } = show(row)
      return <li key={row.id}>
        <input type="checkbox" aria-label={`${row.id} 고르기`} checked={chosen.includes(row.id)}
          onChange={event => setChosen(list => event.target.checked ? [...list, row.id] : list.filter(id => id !== row.id))} />
        <button type="button" className="argos-row" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>
          <span className="argos-meta">{`${meta} · ${row.id}`}
            {row.status === 'pending' && <em>대기</em>}{row.item.deleted ? <em>지움</em> : !row.item.enabled && <em>꺼짐</em>}{flag && <em>{flag}</em>}</span>
          {title && <strong>{title}</strong>}
          <span className="argos-line">{line}</span>
          {row.live !== undefined && <span className="argos-live">{liveLine(row, item => show({ ...row, item }).line)}</span>}
        </button>
        {pair && <p className="argos-pair">{pair}</p>}
        {open === row.id && <div className="argos-open">{editor(row, done, close)}</div>}
      </li>
    })}</ul>
    {found.length > shown && <button type="button" onClick={() => setMore({ search, count: shown + pageSize })}>{`${found.length - shown}개 더 보기`}</button>}

    <Upload kind={kind} onDone={done} />
  </>
}
