'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from '@/shared/ui/Link'
import type { Camera, ItemAnswer, Settings } from '../contract'
import { BuildingError, buildingMessage, buildingRequest } from './building-request'
import { BuildingList, itemHref, modeLabel } from './BuildingList'
import { fixtureConflict } from './fixtures'
import { MapFrame, type MapHandle } from './MapFrame'
import { ReferencePhotos } from './ReferencePhotos'
import { makeBinding, SettingControls } from './SettingControls'

const empty: Settings = {}

export function BuildingEditor({ itemKey }: { itemKey: string }) {
  const router = useRouter()
  const map = useRef<MapHandle>(null)
  const [item, setItem] = useState<ItemAnswer>()
  const [draft, setDraft] = useState<Settings>(empty)
  const [shown, setShown] = useState<'after' | 'before'>('after')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [picking, setPicking] = useState(false)
  const [choose, setChoose] = useState(false)

  const load = useCallback(async () => {
    try {
      const answer = await buildingRequest<ItemAnswer>('/api/admin/buildings/item?key=' + encodeURIComponent(itemKey))
      setItem(answer)
      setDraft(answer.settings)
      setConflict(false)
    } catch (error) { setMessage(buildingMessage(error)) }
  }, [itemKey])
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && new URLSearchParams(location.search).has('conflict')) fixtureConflict()
    load()
  }, [load])

  const open = useCallback((key: string) => router.push(itemHref(key)), [router])
  const dirty = useMemo(() => !!item && JSON.stringify(draft) !== JSON.stringify(item.settings), [draft, item])
  const bind = useMemo(() => item && makeBinding(item.auto, draft, setDraft), [item, draft])

  async function act(run: () => Promise<string>) {
    setBusy(true)
    setMessage('')
    try { setMessage(await run()) } catch (error) {
      setMessage(buildingMessage(error))
      if (error instanceof BuildingError && error.code === 'BUILDING_CHANGED') setConflict(true)
    } finally { setBusy(false) }
  }
  const save = () => act(async () => {
    const result = await buildingRequest<{ version: number }>('/api/admin/buildings/settings', 'POST', { key: itemKey, baseVersion: item!.version, settings: draft, note: note.trim() })
    setItem(before => before && { ...before, version: result.version, settings: draft, mode: before.mode === 'model' ? 'model' : Object.keys(draft).length ? 'settings' : 'auto' })
    setNote('')
    return `저장했습니다. 판본 ${result.version}`
  })
  const publish = () => act(async () => {
    await buildingRequest('/api/admin/buildings/publish', 'POST', { keys: [itemKey] })
    return '지도에 올렸습니다. 1분 안에 보입니다.'
  })
  const restore = (version: number) => act(async () => {
    await buildingRequest('/api/admin/buildings/restore', 'POST', { key: itemKey, version })
    await load()
    return `판본 ${version}으로 되돌렸습니다.`
  })

  if (!item || !bind) return message ? <p role="alert" className="admin-alert">{message}</p> : <p className="admin-empty" role="status">불러오는 중</p>

  return <div className="bld-editor">
    <header className="bld-head">
      <div>
        <p className="admin-page-eyebrow">{item.zone} · {item.key}</p>
        <h2>{item.name ?? '이름 없는 건물'} <span className={'bld-mode ' + item.mode}>{modeLabel[item.mode]}</span></h2>
        <p>{item.address}</p>
      </div>
      <div className="bld-pick">
        <button type="button" aria-pressed={picking} onClick={() => { map.current?.pick(!picking); setPicking(!picking) }}>지도에서 고르기</button>
        <button type="button" aria-expanded={choose} onClick={() => setChoose(!choose)}>명단·검색에서 고르기</button>
        <Link href="/admin/buildings" className="bld-back">건물 첫 화면</Link>
      </div>
    </header>
    {choose && <div className="admin-panel"><BuildingList zones={[{ id: 'jongno', name: '종로' }, { id: 'namsan', name: '남산' }]} onPick={key => { setChoose(false); open(key) }} /></div>}

    <div className="bld-columns">
      <section className="bld-col-photos admin-panel" aria-labelledby="bld-photos-title">
        <h2 id="bld-photos-title">실물 사진</h2>
        <ReferencePhotos item={item} onLook={(camera: Camera) => map.current?.look(camera)} />
      </section>

      <section className="bld-col-map admin-panel" aria-labelledby="bld-map-title">
        <div className="admin-panel-heading"><h2 id="bld-map-title">지도</h2>
          <div className="bld-toggle" role="group" aria-label="같은 카메라에서 비교">
            <button type="button" aria-pressed={shown === 'before'} onClick={() => setShown('before')}>바꾸기 전</button>
            <button type="button" aria-pressed={shown === 'after'} onClick={() => setShown('after')}>바꾼 뒤</button>
          </div></div>
        <MapFrame ref={map} itemKey={itemKey} point={item.point} settings={shown === 'before' ? null : draft} onPicked={open} />
      </section>

      <section className="bld-col-controls admin-panel" aria-labelledby="bld-controls-title">
        <h2 id="bld-controls-title">조절</h2>
        <SettingControls bind={bind} />
        <div className="bld-savebar">
          <label>저장 메모<input value={note} maxLength={200} onChange={event => setNote(event.target.value)} /></label>
          <div className="bld-actions">
            <button type="button" className="admin-primary-action" onClick={save} disabled={busy || !dirty}>저장</button>
            <button type="button" onClick={publish} disabled={busy || dirty || item.version < 1}>지도에 올리기</button>
            <button type="button" onClick={() => { setDraft(empty) }} disabled={busy || !Object.keys(draft).length}>모두 자동으로</button>
          </div>
        </div>
        {message && <p role="status" className={conflict ? 'admin-alert' : 'admin-notice'}>{message}</p>}
        {conflict && <button type="button" onClick={load}>새 내용 불러오기</button>}
        <details className="bld-versions"><summary>이전 판본 {item.versions.length}개</summary>
          <ul className="operator-history">{item.versions.map(version => <li key={version.version}>
            <span>판본 {version.version} · {version.savedAt} · {version.by}<br /><small>{version.note}</small></span>
            <button type="button" onClick={() => restore(version.version)} disabled={busy || version.version === item.version}>되돌리기</button></li>)}</ul></details>
      </section>
    </div>

    <section className="admin-panel" aria-labelledby="bld-facts-title">
      <h2 id="bld-facts-title">대조표</h2>
      <div className="bld-scroll" tabIndex={0} role="region" aria-label="대조표">
        <table className="outcomes"><thead><tr><th>항목</th><th>지도에 쓴 값</th><th>채택한 자료</th><th>자료별 값 · 원자료 행</th></tr></thead>
          <tbody>{item.facts.map(fact => <tr key={fact.item} className={fact.differs ? 'bld-differs' : undefined}>
            <th scope="row">{fact.item}{fact.differs && <small> · 어긋남</small>}</th><td>{fact.used}</td><td>{fact.from}</td>
            <td>{fact.seen.length ? <ul className="bld-seen">{fact.seen.map((seen, index) => <li key={index}>{seen.source} {seen.value} · {seen.row}{seen.rejected && <em> · 거절: {seen.rejected}</em>}</li>)}</ul> : '다른 자료 없음'}</td></tr>)}</tbody></table>
      </div>
    </section>

    <section className="admin-panel" aria-labelledby="bld-records-title">
      <h2 id="bld-records-title">기록</h2>
      <dl className="bld-records">
        <dt>실제로 그린 방법</dt><dd>{item.records.drawn}</dd>
        {item.records.failure && <><dt>실패 이유</dt><dd>{item.records.failure}</dd></>}
        <dt>판정 항목</dt><dd><ul>{item.records.judgements.map(each => <li key={each.item}>{each.ok ? '맞음' : '다름'} · {each.item} · {each.note}</li>)}</ul></dd>
      </dl>
      {item.records.compare && /* eslint-disable-next-line @next/next/no-img-element */ <figure><img src={item.records.compare} alt="사진과 지도 비교 그림" /><figcaption>비교 그림</figcaption></figure>}
    </section>
  </div>
}
