'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from '@/shared/ui/Link'
import { kindLabel, landmarkStateLabel, type FoundBuilding, type LandmarkRow, type ListView } from '../contract'
import { adaptList } from './api-adapt.mjs'
import { buildingMessage, buildingRequest } from './building-request'

export const itemHref = (key: string) => '/admin/buildings/item?key=' + encodeURIComponent(key)

/** Landmarks (명소) 50 at a time, with search, zone and state. A landmark opens its first building. */
export function BuildingList({ zones, label, count, onPick }: { zones: { id: string; name: string }[]; label?: string; count?: string; onPick?: (key: string, tile?: string) => void }) {
  const [query, setQuery] = useState({ q: '', zone: '', state: '' })
  const [rows, setRows] = useState<LandmarkRow[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [found, setFound] = useState<FoundBuilding[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (asked: typeof query, cursor?: string) => {
    setBusy(true)
    setMessage('')
    try {
      const params = new URLSearchParams({ zone: asked.zone, state: asked.state, q: asked.q })
      if (count) params.set('count', count)
      if (cursor) params.set('cursor', cursor)
      const answer: ListView = adaptList(await buildingRequest<unknown>('/api/admin/buildings?' + params))
      setRows(before => cursor ? [...before, ...answer.rows] : answer.rows)
      setNext(answer.next)
      if (!cursor) setFound(answer.buildings)
    } catch (error) {
      setMessage(buildingMessage(error))
    } finally {
      setBusy(false)
    }
  }, [count])
  useEffect(() => { load({ q: '', zone: '', state: '' }) }, [load])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const asked = { q: String(form.get('q') ?? '').trim().slice(0, 80), zone: String(form.get('zone') ?? ''), state: String(form.get('state') ?? '') }
    setQuery(asked)
    load(asked)
  }
  return <section className="bld-list" aria-labelledby="bld-list-title">
    <h2 id="bld-list-title">{label ?? '명소'} {rows.length}곳{next ? ' 이상' : ''}</h2>
    <form className="bld-search" onSubmit={submit} role="search">
      <label>이름·번호·건물키<input type="search" name="q" defaultValue={query.q} maxLength={80} /></label>
      <label>구역<select name="zone" defaultValue={query.zone}><option value="">전체</option>{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
      <label>상태<select name="state" defaultValue={query.state}><option value="">전체</option>
        {Object.entries(landmarkStateLabel).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <button type="submit" disabled={busy}>찾기</button>
    </form>
    {found.length > 0 && <><h3>건물 {found.length}채</h3><ul className="operator-list bld-rows">{found.map(row => <li key={row.key}>
      {onPick ? <button type="button" className="bld-row" onClick={() => onPick(row.key, row.tile ?? undefined)}><FoundText row={row} /></button>
        : <Link className="bld-row" href={itemHref(row.key) + (row.tile ? '&tile=' + encodeURIComponent(row.tile) : '')}><FoundText row={row} /></Link>}</li>)}</ul></>}
    {message && <p role="alert" className="admin-alert">{message} <button type="button" onClick={() => load(query)}>다시 시도</button></p>}
    {rows.length ? <ul className="operator-list bld-rows">{rows.map(row => <li key={row.id}>
      {row.buildingKeys[0]
        ? onPick ? <button type="button" className="bld-row" onClick={() => onPick(row.buildingKeys[0])}><RowText row={row} /></button>
          : <Link className="bld-row" href={itemHref(row.buildingKeys[0])}><RowText row={row} /></Link>
        : <div className="bld-row"><RowText row={row} /></div>}
    </li>)}</ul> : !message && <p className="admin-empty">{busy ? '불러오는 중' : '조건에 맞는 명소가 없습니다.'}</p>}
    {next && <p><button type="button" onClick={() => load(query, next)} disabled={busy}>다음 명소 50곳</button></p>}
  </section>
}

function RowText({ row }: { row: LandmarkRow }) {
  return <><strong>{row.name}</strong>
    <span>{row.zoneName} · {kindLabel[row.kind] ?? row.kind} · {landmarkStateLabel[row.state] ?? row.state}</span>
    <small>{row.buildingKeys.length ? row.buildingKeys.join(', ') : '연결된 건물 없음'}{row.reason ? ' · ' + row.reason : ''}</small></>
}

function FoundText({ row }: { row: FoundBuilding }) {
  return <><strong>{row.name ?? '이름 없는 건물'}</strong><span>{row.address ?? ''}</span><small>{row.key} · 판본 {row.version}</small></>
}
