'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { baselineNames, stageNames, type StageState } from '../contract'
import { adaptSummary, type FailingCheck } from './api-adapt.mjs'
import { buildingMessage, buildingRequest } from './building-request'
import { BuildingList } from './BuildingList'

const stateClass: Record<StageState, string> = { 통과: 'ok', 실패: 'bad', 대기: 'wait', '안 함': 'none' }
type Summary = ReturnType<typeof adaptSummary>

export function BuildingsHome() {
  const [summary, setSummary] = useState<Summary>()
  const [message, setMessage] = useState('')
  const [picked, setPicked] = useState<string>()
  const [cell, setCell] = useState<{ zone: string; name: string; state: StageState; value?: string; evidence?: string }>()

  const load = useCallback(() => {
    setMessage('')
    buildingRequest<unknown>('/api/admin/buildings/summary').then(raw => setSummary(adaptSummary(raw)), error => setMessage(buildingMessage(error)))
  }, [])
  useEffect(load, [load])

  if (message) return <p role="alert" className="admin-alert">{message} <button type="button" onClick={load}>다시 시도</button></p>
  if (!summary) return <p className="admin-empty" role="status">불러오는 중</p>
  const count = summary.counts.find(each => each.key === picked)

  return <>
    <section aria-labelledby="bld-counts">
      <h2 id="bld-counts">남은 일</h2>
      <ul className="bld-counts">{summary.counts.map(each => <li key={each.key}>
        <button type="button" aria-pressed={picked === each.key} onClick={() => setPicked(picked === each.key ? undefined : each.key)}>
          <strong>{each.value.toLocaleString('ko-KR')}</strong><span>{each.label}</span></button>
      </li>)}</ul>
      {count && <CountRows count={count.key} rows={count.rows} summary={summary} />}
    </section>

    <section aria-labelledby="bld-zones">
      <h2 id="bld-zones">구역 단계</h2>
      {summary.zones.length ? <div className="bld-zones">{summary.zones.map(zone => <div key={zone.id} className="bld-zone" role="group" aria-label={zone.name}>
        <h3>{zone.name}</h3>
        <div className="bld-cells">{[...stageNames.map((label, i) => ({ id: String(i + 1), label, state: zone.stages[i] })),
          ...baselineNames.map((label, i) => ({ id: 'B' + (i + 1), label, state: zone.baseline[i] }))].map(each =>
          <button key={each.id} type="button" className={'bld-cell ' + stateClass[each.state]} aria-pressed={cell?.zone === zone.id && cell.name === each.label}
            onClick={() => setCell({ zone: zone.id, name: each.label, state: each.state, ...zone.cells[each.id] })}>
            <small>{each.label}</small><b>{each.state}</b></button>)}
        </div>
      </div>)}</div> : <p className="admin-empty">기록한 구역이 없습니다.</p>}
      {cell && <p className="admin-notice bld-cell-detail" role="status"><strong>{summary.zones.find(zone => zone.id === cell.zone)?.name} · {cell.name} · {cell.state}</strong><br />
        {cell.value ? cell.value + (cell.evidence ? ' · ' + cell.evidence : '') : '기록한 값이 없습니다.'}</p>}
    </section>

    <Release revision={summary.revision} onDone={load} />
    <BuildingList zones={summary.zones} />
  </>
}

function CountRows({ count, rows, summary }: { count: string; rows: string; summary: Summary }) {
  if (rows === 'checks') {
    const list: FailingCheck[] = summary.failing.filter(row => (count === 'belowGwangju') === row.check.startsWith('B'))
    return <ul className="operator-list bld-detail" aria-label="실패한 확인">{list.length ? list.map(row => <li key={row.zone + row.stage + row.check}>
      <strong>{row.zoneName} · {row.check}</strong><br /><span>{row.value}{row.evidence ? ' · ' + row.evidence : ''}</span></li>) : <li>실패한 확인이 없습니다.</li>}</ul>
  }
  if (rows === 'stages') {
    const entries = Object.entries(summary.missingStages).filter(([, list]) => list.length)
    return <ul className="operator-list bld-detail" aria-label="기록 없는 단계">{entries.length ? entries.map(([zone, list]) => <li key={zone}>
      <strong>{summary.zones.find(each => each.id === zone)?.name ?? zone}</strong><br />{list.map(stage => stageNames[stage - 1]).join(', ')}</li>) : <li>기록 없는 단계가 없습니다.</li>}</ul>
  }
  return <p className="admin-notice bld-detail">아래 명소 목록에서 고릅니다.</p>
}

/** The current release and rolling back to an earlier one. */
function Release({ revision, onDone }: { revision: number | null; onDone: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = Number(new FormData(event.currentTarget).get('revision'))
    setBusy(true)
    try {
      const done = await buildingRequest<{ revision: number }>('/api/admin/buildings/rollback', 'POST', { revision: target })
      setMessage(`발행 ${done.revision}으로 올렸습니다. 1분 안에 보입니다.`)
      onDone()
    } catch (error) { setMessage(buildingMessage(error)) } finally { setBusy(false) }
  }
  return <section aria-labelledby="bld-release">
    <h2 id="bld-release">지도에 올린 판</h2>
    <p>{revision === null ? '올린 적이 없습니다.' : `지금 발행 ${revision}번입니다.`}</p>
    {revision !== null && revision > 1 && <form className="bld-search" onSubmit={submit}>
      <label>되돌릴 발행 번호<input name="revision" type="number" min={1} max={revision - 1} defaultValue={revision - 1} required /></label>
      <button type="submit" disabled={busy}>이 발행으로 되돌리기</button>
    </form>}
    {message && <p role="status" className="admin-notice">{message}</p>}
  </section>
}
