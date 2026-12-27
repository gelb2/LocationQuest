'use client'
import { useState } from 'react'
import { limits, tongues, tours as sources, type Stop, type Tongue } from '@/shared/seoul-tours/contract.mjs'
import type { TourPlaces } from '@/shared/seoul-tours/route.mjs'
import { far, isPoint } from '@/shared/seoul-tours/walk.mjs'
import type { Draft } from './draft'
import type { TourMapHandle } from './tour-map'

export const tongueLabel: Record<Tongue, string> = { en: '영어', ja: '일본어', de: '독일어' }
const readPoint = (text: string) => { const point = text.split(',').map(part => Number(part.trim() || NaN)); return isPoint(point) ? point.map(value => +value.toFixed(6)) : undefined }

/** 코스 하나에 장소를 더하는 판. 다른 코스에 있는 장소를 고르거나, 이름과 위도·경도로 새로 넣는다. */
export function AddStop({ tour, tours, places, map, picking, spot, onSpot, onPick, onAdd, onClose }: {
  tour: Draft; tours: Draft[]; places: TourPlaces[]; map: TourMapHandle; picking: boolean; spot: string
  onSpot: (text: string) => void; onPick: (on: boolean) => void; onAdd: (stop: Stop) => void; onClose: () => void }) {
  const [words, setWords] = useState(''), [name, setName] = useState(''), [said, setSaid] = useState<Partial<Record<Tongue, string>>>({})
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const full = tour.stops.length >= limits.stops, has = (one: string) => tour.stops.some(stop => stop.name === one), point = readPoint(spot)
  // 이 코스가 처음에 가졌던 장소, 다른 저장소 코스, 만든 코스 순으로 보인다. 이름이 같은 장소는 한 번만 보인다.
  const seen = new Set<string>()
  const groups = [...places.toSorted((a, b) => Number(b.id === tour.id) - Number(a.id === tour.id)).map(({ id, stops }) => ({ id, title: sources.find(one => one.id === id)?.title ?? id, stops })), ...tours.map(({ id, title, stops }) => ({ id: 'added-' + id, title: title || '이름 없는 코스', stops }))]
    .map(group => ({ ...group, stops: group.stops.filter(stop => stop.name.includes(words.trim()) && !seen.has(stop.name) && seen.add(stop.name)) })).filter(group => group.stops.length)

  async function add() {
    const own = name.trim()
    if (!own || own.length > limits.name) return setNote(`이름을 1~${limits.name}자로 적으세요.`)
    if (has(own)) return setNote('이미 이 코스에 있는 이름입니다. 다른 이름을 적으세요.')
    if (!point) return setNote('서울 안의 위도와 경도를 쉼표로 나누어 적거나 지도에서 누르세요.')
    setBusy(true); setNote(map.ready ? '걸을 수 있는 자리를 찾는 중입니다.' : '지도가 열리면 걸을 수 있는 자리를 찾습니다.')
    const found = await map.ask({ spot: point })
    setBusy(false)
    if (!('at' in found)) return setNote('reason' in found && found.reason === 'none' ? '둘레 200m 안에 다른 길과 이어진 걷는 길이 없습니다. 자리를 옮기세요.' : '지도 자료를 받지 못했습니다. 다시 누르세요.')
    const kept = Object.fromEntries(tongues.map(tongue => [tongue, said[tongue]?.trim()]).filter(([, value]) => value)) as Partial<Record<Tongue, string>>
    onAdd({ name: own, at: found.at, ...(Object.keys(kept).length && { words: kept }) })
    setName(''); setSaid({}); onSpot('')
    const moved = Math.round(far(point, found.at))
    setNote(`${own} 장소를 넣었습니다.${moved > 2 ? ` 적은 자리에서 ${moved}m 떨어진 걷는 길 위에 놓았습니다.` : ''}`)
  }

  return <section className="admin-panel course-group" aria-label="장소 더하기">
    <div className="course-head"><h2>{`${tour.title || '새 코스'}에 장소 더하기`}</h2><span className="course-note">{`${tour.stops.length} / ${limits.stops}곳`}</span><button type="button" onClick={onClose}>닫기</button></div>
    {full && <p className="course-longer">{`지도의 번호 표식이 ${limits.stops}까지라 더 넣을 수 없습니다. 장소를 빼면 다시 넣을 수 있습니다.`}</p>}
    <h3>있는 장소에서 고르기</h3>
    <label>장소 찾기<input type="search" value={words} maxLength={limits.name} onChange={event => setWords(event.target.value)} /></label>
    <div className="tour-spots">{groups.length ? groups.map(group => <div key={group.id} role="group" aria-label={group.title}><p className="course-note">{group.title}</p>
      <div className="course-choices">{group.stops.map(stop => <button type="button" key={stop.name} disabled={full || has(stop.name)} onClick={() => { onAdd(stop); setNote(`${stop.name} 장소를 넣었습니다.`) }}>{stop.name}</button>)}</div></div>)
      : <p className="course-note">찾는 장소가 없습니다.</p>}</div>
    <h3>새 장소 넣기</h3>
    <div className="tour-tongues">
      <label>한국어 이름<input type="text" value={name} maxLength={limits.name} onChange={event => setName(event.target.value)} /></label>
      {tongues.map(tongue => <label key={tongue}>{`${tongueLabel[tongue]} 이름`}<input type="text" lang={tongue} value={said[tongue] ?? ''} maxLength={limits.name * 2} onChange={event => setSaid({ ...said, [tongue]: event.target.value })} /></label>)}
    </div>
    <p className="course-note">외국어 이름을 비우면 지도에 있는 번역을 쓰고, 번역이 없으면 한국어 이름을 소리대로 옮겨 적습니다.</p>
    <label>위도와 경도<input type="text" value={spot} placeholder="37.565858, 126.972705" onChange={event => onSpot(event.target.value)} /></label>
    <div className="course-choices">
      <button type="button" aria-pressed={picking} disabled={!map.ready} onClick={() => onPick(!picking)}>{picking ? '지도에서 자리를 누르세요' : '지도에서 고르기'}</button>
      <button type="button" disabled={!map.ready || !point} onClick={() => point && map.look(point)}>지도에서 보기</button>
      <button type="button" className="course-primary" disabled={full || busy} onClick={() => void add()}>장소 넣기</button>
    </div>
    <p role="status">{note}</p>
  </section>
}
