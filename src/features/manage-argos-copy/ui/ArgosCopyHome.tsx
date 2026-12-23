'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  countryLabel, genreLabel, languageLabel, languages, limits, numberFields, numberLabel, situationOf, situations, sourceLabel, statusLabel,
  type CopyItem, type Lang, type NumberField, type Status,
} from '@/shared/argos-copy/contract.mjs'
import type { BulkChange, CopyList, CopyVersion, ImportResult, ListedItem, RowError } from '../contract'

const errors: Record<string, string> = {
  INVALID_ITEM: '빨간 줄에 적은 칸을 고치세요.',
  COPY_CHANGED: '다른 곳에서 먼저 저장했습니다. 바뀐 값을 확인하고 다시 저장하세요.',
  COPY_LIMIT: `문구는 ${limits.total}개까지 둡니다.`,
  BODY_TOO_LARGE: '파일이나 입력이 너무 큽니다. 파일은 2MB까지 올립니다.',
  SUPER_ADMIN_REQUIRED: '최고관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  STORE_UNAVAILABLE: '저장소에 연결하지 못했습니다.',
}
const failed = '저장 결과를 확인하지 못했습니다. 목록을 다시 읽고 확인하세요.'
const originLabel: Record<CopyVersion['origin'], string> = { operator: '직접 저장', upload: '올리기', approve: '목록에서 바꿈', restore: '되돌리기' }
const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
const pageSize = 50

const groups = [...new Set(situations.map(item => item.group))]
const situationOptions = (only: 'all' | 'addable') => groups.map(group => <optgroup key={group} label={group}>
  {situations.filter(item => item.group === group && (only === 'all' || item.addable)).map(item => <option key={item.key} value={item.key}>{item.label} ({item.key})</option>)}
</optgroup>)

/** 목록과 검색에 쓰는 첫 언어. */
const said = (item: CopyItem) => item.text[languages.find(lang => item.text[lang]?.text) ?? 'ko'] ?? {}

async function call(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  return { ok: response.ok, body: await response.json() as Record<string, unknown> }
}
const post = (url: string, value: unknown) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
const codeMessage = (body: Record<string, unknown>) => errors[String(body.code)] ?? failed

type Draft = {
  genre: string; situation: string; source: string; status: Status; once: string; enabled: boolean; countries: string[]
  numbers: Record<NumberField, string>; text: Record<Lang, { channel: string; text: string; glitch: string }>
}

function draftOf(row: ListedItem | null): Draft {
  const item = row?.item
  const number = (name: NumberField) => item?.[name] === null || item?.[name] === undefined ? '' : String(item[name])
  return {
    genre: item?.genre ?? '', situation: item?.situation ?? 'TANK_CRUSH', source: item?.source ?? 'original', status: row?.status ?? 'approved',
    once: item?.once === true ? 'true' : item?.once === false ? 'false' : '', enabled: item?.enabled ?? true, countries: item?.countries ?? [],
    numbers: { atSec: number('atSec'), seconds: number('seconds'), weight: number('weight'), priority: number('priority'), gap: number('gap') },
    text: Object.fromEntries(languages.map(lang => [lang, { channel: item?.text[lang]?.channel ?? '', text: item?.text[lang]?.text ?? '',
      glitch: item?.text[lang]?.glitch ?? '' }])) as Draft['text'],
  }
}

function Preview({ said }: { said: Draft['text'][Lang] }) {
  return <div className="argos-preview">
    {said.glitch && <div className="argos-ticker" data-glitch><span>{said.channel || '채널'}</span><p>{said.glitch}</p></div>}
    <div className="argos-ticker"><span>{said.channel || '채널'}</span><p>{said.text || '본문'}</p></div>
  </div>
}

function History({ row, onRestored }: { row: ListedItem; onRestored: (message: string) => void }) {
  const [versions, setVersions] = useState<CopyVersion[] | null>(null)
  const [message, setMessage] = useState('')

  async function load() {
    try {
      const { ok, body } = await call('/api/admin/argos-copy/history?id=' + encodeURIComponent(row.id))
      if (ok) setVersions(body.versions as CopyVersion[])
      else setMessage(codeMessage(body))
    } catch { setMessage('고친 기록을 읽지 못했습니다.') }
  }
  async function restore(version: number) {
    try {
      const { ok, body } = await post('/api/admin/argos-copy/restore', { id: row.id, version, baseVersion: row.version })
      if (ok) onRestored(`${row.id}의 ${version}번 판본을 다시 저장했습니다.`)
      else setMessage(codeMessage(body))
    } catch { setMessage(failed) }
  }

  if (!row.version) return <p className="argos-note">고친 기록이 없습니다.</p>
  if (!versions) return <><button type="button" onClick={load}>고친 기록 {row.version}개 보기</button>{message && <p role="status">{message}</p>}</>
  return <>
    <ol className="argos-history">{versions.map(version => <li key={version.version}>
      <strong>{`${version.version}번 · ${statusLabel[version.status]} · ${originLabel[version.origin]}`}</strong>
      <span>{`${kst.format(new Date(version.createdAt))} · ${version.actorName ?? '이름 없음'}${version.item.enabled ? '' : ' · 꺼짐'}`}</span>
      <p>{said(version.item).text}</p>
      {version.version !== row.version && <button type="button" onClick={() => restore(version.version)}>이 판본으로</button>}
    </li>)}</ol>
    {message && <p role="status">{message}</p>}
  </>
}

function Editor({ row, onDone, onClose }: { row: ListedItem | null; onDone: (message: string) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(() => draftOf(row))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [wrong, setWrong] = useState<string[]>([])
  const at = situationOf(draft.situation)
  const washington = draft.situation === 'NEWS_INTRO_WASHINGTON' && (row?.isDefault ?? false) && draft.source === 'original'
  const set = (patch: Partial<Draft>) => setDraft(value => ({ ...value, ...patch }))
  // 초를 정하는 것은 원문 뉴스 셋과 시각을 정해 더하는 뉴스뿐이다.
  const timedAt = draft.situation === 'atSec' || (at?.mode === 'timed' && row !== null && row.item.atSec !== null)
  const setSaid = (lang: Lang, name: 'channel' | 'text' | 'glitch', value: string) =>
    setDraft(current => ({ ...current, text: { ...current.text, [lang]: { ...current.text[lang], [name]: value } } }))

  async function send(value: Record<string, unknown>, done: string) {
    setBusy(true)
    setMessage('')
    setWrong([])
    try {
      const { ok, body } = await post('/api/admin/argos-copy', value)
      if (ok) return onDone(done.replace('%', String(body.id)))
      setWrong(Array.isArray(body.errors) ? body.errors as string[] : [])
      setMessage(codeMessage(body))
    } catch { setMessage(failed) } finally { setBusy(false) }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const by = (name: 'channel' | 'text' | 'glitch') => Object.fromEntries(languages.map(lang => [lang, draft.text[lang][name]]))
    const item = {
      genre: draft.genre, situation: draft.situation, ...draft.numbers, atSec: timedAt ? draft.numbers.atSec : null,
      channel: by('channel'), text: by('text'), ...(washington ? { glitch: by('glitch') } : {}),
      once: draft.once, enabled: draft.enabled, source: draft.source, ...(at?.group === '전투' ? { countries: draft.countries } : {}),
    }
    void send({ id: row?.id, baseVersion: row?.version ?? 0, status: draft.status, item }, '%를 저장했습니다.')
  }

  const placeholder: Record<NumberField, string> = {
    atSec: '', seconds: '글자 수에 맞춤', weight: '1', priority: String(at?.priority ?? 4), gap: String(at?.gap ?? 22),
  }
  const numbers = (Object.keys(numberFields) as NumberField[]).filter(name => name !== 'atSec' || timedAt)

  return <form className="argos-editor" onSubmit={save}>
    <div className="argos-fields">
      <label>상황<select value={draft.situation} disabled={row !== null} onChange={event => set({ situation: event.target.value })}>
        {situationOptions(row ? 'all' : 'addable')}
      </select></label>
      <label>종류<select value={draft.genre} onChange={event => set({ genre: event.target.value })}>
        {!row && <option value="">상황에 맞춤</option>}
        {Object.entries(genreLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>승인 상태<select value={draft.status} onChange={event => set({ status: event.target.value as Status })}>
        {Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>원문 출처<select value={draft.source} onChange={event => set({ source: event.target.value })}>
        {Object.entries(sourceLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={draft.enabled} onChange={event => set({ enabled: event.target.checked })} />게임에 내보내기 켜기</label>
    </div>
    {at?.group === '전투' && <fieldset className="argos-countries">
      <legend>나라</legend>
      {Object.entries(countryLabel).map(([code, label]) => <label key={code} className="check">
        <input type="checkbox" checked={draft.countries.includes(code)}
          onChange={event => set({ countries: event.target.checked ? [...draft.countries, code] : draft.countries.filter(value => value !== code) })} />{label}
      </label>)}
    </fieldset>}
    <div className="argos-langs">{languages.map(lang => <fieldset key={lang} lang={lang}>
      <legend>{languageLabel[lang]}</legend>
      <label>채널<input value={draft.text[lang].channel} maxLength={limits.channel} onChange={event => setSaid(lang, 'channel', event.target.value)} /></label>
      <label>본문<textarea value={draft.text[lang].text} maxLength={limits.text} rows={6} onChange={event => setSaid(lang, 'text', event.target.value)} /></label>
      {washington && <label>깨진 화면 문구<textarea value={draft.text[lang].glitch} maxLength={limits.glitch} rows={2}
        onChange={event => setSaid(lang, 'glitch', event.target.value)} /></label>}
      <Preview said={draft.text[lang]} />
    </fieldset>)}</div>
    <div className="argos-fields">
      {numbers.map(name => <label key={name}>{numberLabel[name]}<input type="number" value={draft.numbers[name]} placeholder={placeholder[name]}
        min={numberFields[name][0]} max={numberFields[name][1]} step={numberFields[name][2] ? 1 : 'any'} required={name === 'atSec' && draft.situation === 'atSec'}
        onChange={event => set({ numbers: { ...draft.numbers, [name]: event.target.value } })} /></label>)}
      <label>한 번만<select value={draft.once} onChange={event => set({ once: event.target.value })}>
        <option value="">상황대로 ({at?.once ? '한 번' : '되풀이'})</option>
        <option value="true">한 번만</option>
        <option value="false">되풀이</option>
      </select></label>
    </div>
    {wrong.length > 0 && <ul className="argos-errors">{wrong.map(line => <li key={line}>{line}</li>)}</ul>}
    <div className="operator-actions">
      <button type="submit" className="argos-primary" disabled={busy}>저장</button>
      {row?.isDefault && row.version > 0 && <button type="button" disabled={busy}
        onClick={() => void send({ id: row.id, baseVersion: row.version, reset: true }, '%를 저장소 문구로 되돌렸습니다.')}>저장소 문구로</button>}
      <button type="button" onClick={onClose}>닫기</button>
    </div>
    {message && <p role="status">{message}</p>}
    {row && <History row={row} onRestored={onDone} />}
  </form>
}

function Upload({ onDone }: { onDone: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [rows, setRows] = useState<RowError[]>([])

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget, file = new FormData(form).get('file')
    if (!(file instanceof File) || !file.size) return setMessage('올릴 파일을 고르세요.')
    if (file.size > limits.uploadBytes) return setMessage(errors.BODY_TOO_LARGE)
    const format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json'
    setBusy(true)
    setRows([])
    setMessage('')
    try {
      const { ok, body } = await call('/api/admin/argos-copy/import?format=' + format, {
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
      <a className="argos-button" href="/api/admin/argos-copy/export?format=json" download>JSON 내려받기</a>
      <a className="argos-button" href="/api/admin/argos-copy/export?format=csv" download>CSV 내려받기</a>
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

export function ArgosCopyHome({ data }: { data: CopyList }) {
  const router = useRouter()
  const [filter, setFilter] = useState({ genre: '', situation: '', status: '', enabled: '', words: '' })
  const [shown, setShown] = useState(pageSize)
  const [open, setOpen] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const words = filter.words.trim().toLowerCase()
  const found = data.items.filter(({ id, item, status }) =>
    (!filter.genre || item.genre === filter.genre) && (!filter.situation || item.situation === filter.situation)
    && (!filter.status || status === filter.status) && (!filter.enabled || String(item.enabled) === filter.enabled)
    && (!words || id.toLowerCase().includes(words) || languages.some(lang =>
      `${item.text[lang]?.channel ?? ''}\n${item.text[lang]?.text ?? ''}`.toLowerCase().includes(words))))
  const picked = data.items.filter(row => chosen.includes(row.id))
  const narrow = (patch: Partial<typeof filter>) => { setFilter(value => ({ ...value, ...patch })); setShown(pageSize) }

  function done(text: string) {
    setMessage(text)
    setOpen(null)
    router.refresh()
  }
  async function bulk(change: BulkChange) {
    setBusy(true)
    setMessage('')
    try {
      const { ok, body } = await post('/api/admin/argos-copy/bulk', { change, items: picked.map(row => ({ id: row.id, baseVersion: row.version })) })
      if (ok) { setChosen([]); done(`${String(body.changed)}개를 바꿨습니다.`) }
      else { setMessage(codeMessage(body)); router.refresh() }
    } catch { setMessage(failed) } finally { setBusy(false) }
  }
  async function publish() {
    setBusy(true)
    setMessage('')
    try {
      const { ok, body } = await post('/api/admin/argos-copy/publish', {})
      if (ok) done(`${String(body.revision)}번째 내보내기를 마쳤습니다. 기본과 다른 문구 ${String(body.items)}개를 게임이 받습니다.`)
      else setMessage(codeMessage(body))
    } catch { setMessage(failed) } finally { setBusy(false) }
  }

  return <>
    <div className="argos-publish">
      <p>{data.release
        ? `마지막 내보내기 ${data.release.revision}번 · ${kst.format(new Date(data.release.createdAt))} · ${data.release.actorName ?? '이름 없음'} · 문구 ${data.release.itemCount}개`
        : '내보낸 적이 없습니다. 게임은 저장소 문구를 씁니다.'}
        {data.changed && <strong> 내보내지 않은 변경이 있습니다.</strong>}</p>
      <button type="button" className="argos-primary" disabled={busy || !data.changed} onClick={publish}>게임에 내보내기</button>
    </div>
    {message && <p role="status" className="argos-message">{message}</p>}

    <div className="argos-fields argos-filter">
      <label>종류<select value={filter.genre} onChange={event => narrow({ genre: event.target.value })}>
        <option value="">모든 종류</option>
        {Object.entries(genreLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>상황<select value={filter.situation} onChange={event => narrow({ situation: event.target.value })}>
        <option value="">모든 상황</option>
        {situationOptions('all')}
      </select></label>
      <label>승인 상태<select value={filter.status} onChange={event => narrow({ status: event.target.value })}>
        <option value="">모두</option>
        {Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>켜기<select value={filter.enabled} onChange={event => narrow({ enabled: event.target.value })}>
        <option value="">모두</option><option value="true">켜짐</option><option value="false">꺼짐</option>
      </select></label>
      <label>글자<input type="search" value={filter.words} onChange={event => narrow({ words: event.target.value })} placeholder="채널, 본문, 번호" /></label>
    </div>
    <div className="operator-actions">
      <button type="button" onClick={() => setOpen(open === '' ? null : '')}>새 문구</button>
      <button type="button" disabled={busy || !picked.length} onClick={() => bulk('approve')}>승인</button>
      <button type="button" disabled={busy || !picked.length} onClick={() => bulk('pending')}>대기로</button>
      <button type="button" disabled={busy || !picked.length} onClick={() => bulk('off')}>끄기</button>
      <button type="button" disabled={busy || !picked.length} onClick={() => bulk('on')}>켜기</button>
      <button type="button" disabled={!found.length} onClick={() => setChosen(found.slice(0, limits.rows).map(row => row.id))}>찾은 문구 모두 고르기</button>
      {picked.length > 0 && <button type="button" onClick={() => setChosen([])}>{picked.length}개 고름 · 풀기</button>}
    </div>
    {open === '' && <Editor row={null} onDone={done} onClose={() => setOpen(null)} />}

    <p className="argos-note">{`${data.items.length}개 가운데 ${found.length}개`}</p>
    <ul className="argos-list">{found.slice(0, shown).map(row => <li key={row.id}>
      <input type="checkbox" aria-label={`${row.id} 고르기`} checked={chosen.includes(row.id)}
        onChange={event => setChosen(list => event.target.checked ? [...list, row.id] : list.filter(id => id !== row.id))} />
      <button type="button" className="argos-row" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>
        <span className="argos-meta">{`${genreLabel[row.item.genre ?? 'news']} · ${situationOf(row.item.situation)?.label ?? row.item.situation} · ${row.id}`}
          {row.status === 'pending' && <em>대기</em>}{!row.item.enabled && <em>꺼짐</em>}</span>
        <strong>{said(row.item).channel}</strong>
        <span className="argos-line">{said(row.item).text}</span>
      </button>
      {open === row.id && <Editor key={`${row.id}-${row.version}`} row={row} onDone={done} onClose={() => setOpen(null)} />}
    </li>)}</ul>
    {found.length > shown && <button type="button" onClick={() => setShown(shown + pageSize)}>{`${found.length - shown}개 더 보기`}</button>}

    <Upload onDone={done} />
  </>
}
