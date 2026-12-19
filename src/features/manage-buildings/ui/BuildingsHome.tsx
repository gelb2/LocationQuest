'use client'

import { useEffect, useState } from 'react'
import { baselineNames, stageNames, type StageState, type SummaryAnswer } from '../contract'
import { buildingMessage, buildingRequest } from './building-request'
import { BuildingList } from './BuildingList'

const stateClass: Record<StageState, string> = { 통과: 'ok', 실패: 'bad', 대기: 'wait', '안 함': 'none' }

export function BuildingsHome() {
  const [summary, setSummary] = useState<SummaryAnswer>()
  const [message, setMessage] = useState('')
  const [picked, setPicked] = useState<{ key: string; label: string }>()
  const [cell, setCell] = useState<{ zone: string; name: string; state: StageState; value?: string; evidence?: string }>()

  useEffect(() => {
    buildingRequest<SummaryAnswer>('/api/admin/buildings/summary').then(setSummary, error => setMessage(buildingMessage(error)))
  }, [])
  if (message) return <p role="alert" className="admin-alert">{message}</p>
  if (!summary) return <p className="admin-empty" role="status">불러오는 중</p>
  const sources = [...summary.sources].sort((a, b) => (a.rows === 0 ? 0 : 1) - (b.rows === 0 ? 0 : 1) || b.rows - a.rows)

  return <>
    <section aria-labelledby="bld-counts">
      <h2 id="bld-counts">남은 일</h2>
      <ul className="bld-counts">{summary.counts.map(count => <li key={count.key}>
        <button type="button" aria-pressed={picked?.key === count.key} onClick={() => setPicked(picked?.key === count.key ? undefined : { key: count.key, label: count.label })}>
          <strong>{count.value.toLocaleString('ko-KR')}</strong><span>{count.label}</span></button>
      </li>)}</ul>
    </section>

    <section aria-labelledby="bld-zones">
      <h2 id="bld-zones">구역 단계</h2>
      <div className="bld-zones">{summary.zones.map(zone => <div key={zone.id} className="bld-zone" role="group" aria-label={zone.name}>
        <h3>{zone.name}</h3>
        <div className="bld-cells">{[...stageNames.map((label, i) => ({ id: String(i + 1), label, state: zone.stages[i] })),
          ...baselineNames.map((label, i) => ({ id: 'B' + (i + 1), label, state: zone.baseline[i] }))].map(each =>
          <button key={each.id} type="button" className={'bld-cell ' + stateClass[each.state]} aria-pressed={cell?.zone === zone.id && cell.name === each.label}
            onClick={() => setCell({ zone: zone.id, name: each.label, state: each.state, ...zone.notes[each.id] })}>
            <small>{each.label}</small><b>{each.state}</b></button>)}
        </div>
      </div>)}</div>
      {cell && <p className="admin-notice bld-cell-detail" role="status"><strong>{summary.zones.find(zone => zone.id === cell.zone)?.name} · {cell.name} · {cell.state}</strong><br />
        {cell.value ? cell.value + (cell.evidence ? ' · ' + cell.evidence : '') : '기록한 값이 없습니다.'}</p>}
    </section>

    <section aria-labelledby="bld-sources">
      <h2 id="bld-sources">자료</h2>
      <div className="bld-scroll" tabIndex={0} role="region" aria-label="자료 표">
        <table className="outcomes"><thead><tr><th>자료</th><th>층</th><th className="num">읽은 행</th><th className="num">채택한 값</th><th className="num">폴백으로 내려온 수</th></tr></thead>
          <tbody>{sources.map(source => <tr key={source.id} className={source.rows === 0 ? 'bld-zero' : undefined}>
            <th scope="row">{source.name}</th><td>{source.layer}</td>
            <td className="num">{source.rows.toLocaleString('ko-KR')}{source.rows === 0 && ' · 읽지 않음'}</td>
            <td className="num">{source.adopted.toLocaleString('ko-KR')}</td><td className="num">{source.fallbacks.toLocaleString('ko-KR')}</td></tr>)}</tbody></table>
      </div>
    </section>

    <BuildingList zones={summary.zones} fixed={picked?.key} fixedLabel={picked?.label} />
  </>
}
