'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from '@/shared/ui/Link'
import type { Camera, ItemView, Settings } from '../contract'
import { adaptItem } from './api-adapt.mjs'
import { BuildingError, buildingMessage, buildingRequest } from './building-request'
import { BuildingList, itemHref } from './BuildingList'
import { MapFrame, type MapHandle } from './MapFrame'
import { ReferencePhotos } from './ReferencePhotos'
import { makeBinding, SettingControls } from './SettingControls'

const empty: Settings = {}
const modeLabel = { auto: '자동 생성', settings: '편집됨', model: '전용 모형' } as const

const tileName = /^-?[0-9]+_-?[0-9]+$/u

export function BuildingEditor({ itemKey, tileHint }: { itemKey: string; tileHint?: string }) {
  const router = useRouter()
  const map = useRef<MapHandle>(null)
  const [item, setItem] = useState<ItemView>()
  const [draft, setDraft] = useState<Settings>(empty)
  const [shown, setShown] = useState<'after' | 'before'>('after')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [picking, setPicking] = useState(false)
  const [choose, setChoose] = useState(false)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      const path = '/api/admin/buildings/item?key=' + encodeURIComponent(itemKey)
      let view = adaptItem(await buildingRequest<unknown>(path))
      const tile = view.tile ?? tileHint
      if (tile) {
        view = adaptItem(await buildingRequest<unknown>(path + '&tile=' + encodeURIComponent(tile)))
        if (!view.identity) view = { ...view, tile, identity: { tile } }
      }
      setItem(view)
      setDraft(view.settings)
      setConflict(false)
    } catch (error) { setLoadError(buildingMessage(error)) }
  }, [itemKey, tileHint])
  useEffect(() => { load() }, [load])

  const open = useCallback((key: string, tile?: string) => router.push(itemHref(key) + (tile && tileName.test(tile) ? '&tile=' + encodeURIComponent(tile) : '')), [router])
  const dirty = useMemo(() => !!item && JSON.stringify(draft) !== JSON.stringify(item.settings), [draft, item])
  const bind = useMemo(() => item && makeBinding(item.auto ?? {}, draft, setDraft), [item, draft])
  const sent = useMemo(() => ({ v: 1 as const, ...draft }), [draft])

  async function act(run: () => Promise<string>) {
    setBusy(true)
    setMessage('')
    setFailed(false)
    try { setMessage(await run()) } catch (error) {
      setFailed(true)
      setMessage(buildingMessage(error))
      if (error instanceof BuildingError && error.code === 'BUILDING_CHANGED') setConflict(true)
    } finally { setBusy(false) }
  }
  const save = () => act(async () => {
    const result = await buildingRequest<{ version: number }>('/api/admin/buildings/settings', 'POST',
      { key: itemKey, baseVersion: item!.version, settings: sent, note: note.trim() || undefined, ...(item!.identity ? { identity: item!.identity } : {}) })
    setNote('')
    await load()
    return `저장했습니다. 판본 ${result.version}`
  })
  const publish = () => act(async () => {
    await buildingRequest('/api/admin/buildings/publish', 'POST', { keys: [itemKey] })
    await load()
    return '지도에 올렸습니다. 1분 안에 보입니다.'
  })
  const restore = (version: number) => act(async () => {
    await buildingRequest('/api/admin/buildings/restore', 'POST', { key: itemKey, version })
    await load()
    return `판본 ${version}으로 되돌렸습니다.`
  })

  if (loadError) return <p role="alert" className="admin-alert">{loadError} <button type="button" onClick={load}>다시 시도</button></p>
  if (!item || !bind) return <p className="admin-empty" role="status">불러오는 중</p>

  return <div className="bld-editor">
    <header className="bld-head">
      <div>
        <p className="admin-page-eyebrow">{item.zone ? item.zoneName + ' · ' : ''}{item.key}</p>
        <h2>{item.name ?? '이름 없는 건물'} <span className={'bld-mode ' + item.mode}>{modeLabel[item.mode]}</span></h2>
      </div>
      <div className="bld-pick">
        <button type="button" aria-pressed={picking} onClick={() => { map.current?.pick(!picking); setPicking(!picking) }}>지도에서 고르기</button>
        <button type="button" aria-expanded={choose} onClick={() => setChoose(!choose)}>명단·검색에서 고르기</button>
        <Link href="/admin/buildings" className="bld-back">건물 첫 화면</Link>
      </div>
    </header>
    {choose && <div className="admin-panel"><BuildingList zones={[]} onPick={(key, tile) => { setChoose(false); open(key, tile) }} /></div>}

    <div className="bld-columns">
      <section className="bld-col-photos admin-panel" aria-labelledby="bld-photos-title">
        <h2 id="bld-photos-title">실물 사진</h2>
        <ReferencePhotos item={item} onChanged={load} onLook={(camera: Camera) => map.current?.look(camera)} />
      </section>

      <section className="bld-col-map admin-panel" aria-labelledby="bld-map-title">
        <div className="admin-panel-heading"><h2 id="bld-map-title">지도</h2>
          <div className="bld-toggle" role="group" aria-label="같은 카메라에서 비교">
            <button type="button" aria-pressed={shown === 'before'} onClick={() => setShown('before')}>바꾸기 전</button>
            <button type="button" aria-pressed={shown === 'after'} onClick={() => setShown('after')}>바꾼 뒤</button>
          </div></div>
        <MapFrame ref={map} itemKey={itemKey} point={item.point} settings={shown === 'before' ? null : sent} onPicked={open} />
      </section>

      <section className="bld-col-controls admin-panel" aria-labelledby="bld-controls-title">
        <h2 id="bld-controls-title">조절</h2>
        {!item.auto && <p className="admin-notice">이 건물의 자동 설정을 읽지 못했습니다. 바꾼 칸만 직접 정한 값으로 저장됩니다.</p>}
        <SettingControls bind={bind} />
        <div className="bld-savebar">
          <label>저장 메모<input value={note} maxLength={200} onChange={event => setNote(event.target.value)} /></label>
          <div className="bld-actions">
            <button type="button" className="admin-primary-action" onClick={save} disabled={busy || !dirty}>저장</button>
            <button type="button" onClick={publish} disabled={busy || dirty || item.version < 1}>지도에 올리기</button>
            <button type="button" onClick={() => setDraft(empty)} disabled={busy || !Object.keys(draft).length}>모두 자동으로</button>
          </div>
        </div>
        {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'admin-alert' : 'admin-notice'}>{message}</p>}
        {conflict && <button type="button" onClick={load}>새 내용 불러오기</button>}
        <details className="bld-versions bld-disclose"><summary>이전 판본 {item.versions.length}개</summary>
          <ul className="operator-history">{item.versions.map(version => <li key={version.version}>
            <span>판본 {version.version} · {version.savedAt} · {version.by}<br /><small>{version.note}</small></span>
            <button type="button" onClick={() => restore(version.version)} disabled={busy || version.version === item.version}>되돌리기</button></li>)}</ul></details>
      </section>
    </div>

    <section className="admin-panel" aria-labelledby="bld-facts-title">
      <h2 id="bld-facts-title">대조표</h2>
      {item.facts ? <div className="bld-scroll" tabIndex={0} role="region" aria-label="대조표">
        <table className="outcomes"><thead><tr><th>항목</th><th>지도에 쓴 값</th><th>채택한 자료</th><th>자료별 값 · 원자료 행</th></tr></thead>
          <tbody>{item.facts.map(fact => <tr key={fact.item} className={fact.differs ? 'bld-differs' : undefined}>
            <th scope="row">{fact.item}{fact.differs && <small> · 어긋남</small>}</th><td>{fact.used}</td><td>{fact.from}</td>
            <td>{fact.seen.length ? <ul className="bld-seen">{fact.seen.map((seen, index) => <li key={index}>{seen.source} {seen.value} · {seen.row}{seen.rejected && <em> · 거절: {seen.rejected}</em>}</li>)}</ul> : '다른 자료 없음'}</td></tr>)}</tbody></table>
      </div> : <p className="admin-empty">이 건물의 대조표가 아직 올라오지 않았습니다.</p>}
    </section>

    <section className="admin-panel" aria-labelledby="bld-records-title">
      <h2 id="bld-records-title">기록</h2>
      <dl className="bld-records">
        <dt>실제로 그린 방법</dt><dd>{item.records.drawn}</dd>
        {item.records.failure && <><dt>실패 이유</dt><dd>{item.records.failure}</dd></>}
        <dt>판정 항목</dt><dd>{item.records.judgements.length ? <ul>{item.records.judgements.map(each => <li key={each.item}>{each.ok ? '맞음' : '다름'} · {each.item}{each.note ? ' · ' + each.note : ''}</li>)}</ul> : '판정한 항목이 없습니다.'}</dd>
      </dl>
      {item.records.compareSrc && /* eslint-disable-next-line @next/next/no-img-element */ <figure><img src={item.records.compareSrc} alt="사진과 지도 비교 그림" /><figcaption>비교 그림</figcaption></figure>}
    </section>
  </div>
}
