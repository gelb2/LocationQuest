'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from '@/shared/ui/Link'
import type { ListAnswer, ListRow } from '../contract'
import { buildingMessage, buildingRequest } from './building-request'

export const modeLabel = { auto: '자동 생성', settings: '편집됨', model: '전용 모형' } as const
export const itemHref = (key: string) => '/admin/buildings/item?key=' + encodeURIComponent(key)

/** Search, filters and the list of 50 buildings. `fixed` is a first-screen number that was pressed (its state filter). */
export function BuildingList({ zones, fixed, fixedLabel, onPick }: {
  zones: { id: string; name: string }[]; fixed?: string; fixedLabel?: string; onPick?: (key: string) => void }) {
  const [query, setQuery] = useState({ q: '', zone: '', state: '' })
  const [rows, setRows] = useState<ListRow[]>([])
  const [total, setTotal] = useState(0)
  const [next, setNext] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (asked: typeof query, cursor?: string) => {
    setBusy(true)
    setMessage('')
    try {
      const params = new URLSearchParams({ zone: asked.zone, state: fixed || asked.state, q: asked.q })
      if (cursor) params.set('cursor', cursor)
      const answer = await buildingRequest<ListAnswer>('/api/admin/buildings?' + params)
      setRows(before => cursor ? [...before, ...answer.rows] : answer.rows)
      setTotal(answer.total)
      setNext(answer.next ?? null)
    } catch (error) {
      setMessage(buildingMessage(error))
    } finally {
      setBusy(false)
    }
  }, [fixed])
  useEffect(() => { load(query) }, [fixed]) // eslint-disable-line react-hooks/exhaustive-deps

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const asked = { q: String(form.get('q') ?? '').trim().slice(0, 120), zone: String(form.get('zone') ?? ''), state: String(form.get('state') ?? '') }
    setQuery(asked)
    load(asked)
  }
  return <section className="bld-list" aria-labelledby="bld-list-title">
    <h2 id="bld-list-title">{fixedLabel ? `${fixedLabel} ${total}채` : `건물 ${total}채`}</h2>
    <form className="bld-search" onSubmit={submit} role="search">
      <label>이름·주소·건물키<input type="search" name="q" defaultValue={query.q} maxLength={120} /></label>
      <label>구역<select name="zone" defaultValue={query.zone}><option value="">전체</option>{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
      {!fixed && <label>상태<select name="state" defaultValue={query.state}><option value="">전체</option><option value="mismatch">어긋남</option><option value="auto-landmark">자동 생성</option></select></label>}
      <button type="submit" disabled={busy}>찾기</button>
    </form>
    {message && <p role="alert" className="admin-alert">{message}</p>}
    {rows.length ? <ul className="operator-list bld-rows">{rows.map(row => <li key={row.key}>
      {onPick ? <button type="button" className="bld-row" onClick={() => onPick(row.key)}><RowText row={row} /></button>
        : <Link className="bld-row" href={itemHref(row.key)}><RowText row={row} /></Link>}
    </li>)}</ul> : <p className="admin-empty">{busy ? '불러오는 중' : '조건에 맞는 건물이 없습니다.'}</p>}
    {next && <p><button type="button" onClick={() => load(query, next)} disabled={busy}>다음 건물 50채</button></p>}
  </section>
}

function RowText({ row }: { row: ListRow }) {
  return <><strong>{row.name ?? '이름 없는 건물'}</strong>
    <span>{row.address}</span>
    <small>{row.key} · {modeLabel[row.mode]}{row.state !== '통과' ? ' · ' + row.state : ''}</small></>
}
