'use client'
import { useState } from 'react'
import { limits, openOn, tongues, tours as sources, type Stop, type TourWords } from '@/shared/seoul-tours/contract.mjs'
import type { TourPlaces } from '@/shared/seoul-tours/route.mjs'
import zoneNames from '../../../../game-map/geodata/cities/seoul/zone-names.json'
import { tongueLabel } from './AddStop'
import { inOriginalOrder, isBuilt, pairKey, walkOf, type Draft, type Reason, type Walks } from './draft'

const byOf = new Map(sources.map(tour => [tour.id, tour.by]))
const districts = Object.values(zoneNames).sort((a, b) => a.localeCompare(b, 'ko'))
export const reasons: Record<Reason, string> = {
  none: '걷는 길이 없습니다.', far: '두 곳이 너무 멉니다.', cut: '이어진 길이 없습니다.',
  rough: '길 밖이나 차도를 20m 넘게 지나야 합니다.', lost: '지도 자료를 받지 못했습니다.',
}

function state(tour: Draft, today: string) {
  if (!tour.shown) return '숨김'
  if (openOn(tour, today)) return '공개 중'
  return tour.from > today ? '시작 전' : '기간이 끝남'
}

export interface TourCardProps {
  tour: Draft; index: number; last: boolean; today: string; places: TourPlaces[]; walks: Walks; adding: boolean
  wrong: (field: string) => string | undefined; onChange: (next: Partial<Draft>) => void; onMove: (step: -1 | 1) => void
  onOriginal: () => void; onAdd: () => void; onRetry: (key: string) => void; onShow: (line: number[][]) => void; onRemove: () => void
}

/** 코스 하나. 이름과 소개, 기간, 자치구, 장소의 순서를 고치고 장소를 뺀다. */
export function TourCard({ tour, index, last, today, places, walks, adding, wrong, onChange, onMove, onOriginal, onAdd, onRetry, onShow, onRemove }: TourCardProps) {
  const [unfolded, setUnfolded] = useState(!tour.stops.length)
  const own = !byOf.has(tour.id), by = byOf.get(tour.id) ?? tour.by, heading = tour.title || (own ? '새 코스' : tour.id), original = inOriginalOrder(tour, places)
  const field = (name: 'title' | 'intro' | 'from' | 'until', label: string, type: string, most?: number) => {
    const error = wrong(`${tour.id}.${name}`)
    return <label>{label}<input type={type} value={tour[name]} maxLength={most} aria-invalid={Boolean(error)} onChange={event => onChange({ [name]: event.target.value })} />
      {error && <span className="course-wrong" role="alert">{error}</span>}</label>
  }
  const speak = (tongue: (typeof tongues)[number], name: 'title' | 'intro', value: string) => {
    const words: TourWords = { ...tour.words, [tongue]: { ...tour.words?.[tongue], [name]: value } }
    onChange({ words })
  }
  const moveStop = (at: number) => onChange({ stops: tour.stops.map((stop, i) => i === at ? tour.stops[at + 1] : i === at + 1 ? tour.stops[at] : stop) })
  function walk(from: Stop | undefined, to: Stop) {
    if (!from || isBuilt(places, from, to)) return
    const found = walkOf(walks, from, to)
    if (!found) return <span className="course-note tour-walk" role="status">{`${from.name}에서 오는 길을 찾는 중`}</span>
    if ('path' in found) return <span className="course-note tour-walk">{`${from.name}에서 ${found.metres.toLocaleString('ko-KR')}m`}{' '}
      <button type="button" onClick={() => onShow([from.at, ...found.path, to.at])}>지도에서 길 보기</button></span>
    return <span className="course-wrong tour-walk" role="alert">{`${from.name}에서 ${to.name}까지 걷는 길을 찾지 못했습니다. ${reasons[found.reason]}`}{' '}
      <button type="button" onClick={() => onRetry(pairKey(from, to))}>다시 찾기</button></span>
  }
  const wrongStops = wrong(`${tour.id}.stops`)
  return <li className="admin-panel" id={`tour-${tour.id}`} data-hidden={openOn(tour, today) ? undefined : ''}>
    <div className="course-head"><h2>{`${index + 1}. ${heading}`}</h2><span className="course-note">{state(tour, today)}</span>
      <div className="course-choices">
        <button type="button" className="course-step" aria-label={heading + ' 위로'} disabled={!index} onClick={() => onMove(-1)}>↑</button>
        <button type="button" className="course-step" aria-label={heading + ' 아래로'} disabled={last} onClick={() => onMove(1)}>↓</button>
        <button type="button" onClick={onRemove}>지우기</button>
      </div></div>
    <p className="course-note">{[by, own && '만든 코스', tour.stops.map(stop => stop.name).join(' → ') || '장소 없음'].filter(Boolean).join(' · ')}</p>
    <label className="check"><input type="checkbox" checked={tour.shown} onChange={event => onChange({ shown: event.target.checked })} />목록에 공개</label>
    <div className="course-fields">{field('title', '이름', 'text', limits.title)}{field('intro', '소개 한 줄', 'text', limits.intro)}{field('from', '시작일', 'date')}{field('until', '종료일', 'date')}</div>
    <details className="course-places"><summary>{'다른 언어' + (tour.words && tongues.some(tongue => tour.words?.[tongue]?.title || tour.words?.[tongue]?.intro) ? ' · 적음' : '')}</summary>
      <p className="course-note">{own ? '비운 언어에는 한국어가 나옵니다.' : '비우면 지도에 있는 번역을 쓰고, 번역이 없으면 한국어가 나옵니다.'}</p>
      <div className="tour-tongues">{tongues.flatMap(tongue => (['title', 'intro'] as const).map(name => <label key={tongue + name}>{`${tongueLabel[tongue]} ${name === 'title' ? '이름' : '소개'}`}
        <input type="text" lang={tongue} value={tour.words?.[tongue]?.[name] ?? ''} maxLength={limits[name] * 2} onChange={event => speak(tongue, name, event.target.value)} /></label>))}</div>
      {wrong(`${tour.id}.words`) && <span className="course-wrong" role="alert">{wrong(`${tour.id}.words`)}</span>}
    </details>
    {own && <details className="course-places"><summary>{'자치구 · ' + (tour.by || '없음')}</summary>
      <div className="course-choices" role="group" aria-label="자치구">{['', ...districts].map(name =>
        <button type="button" key={name} aria-pressed={(tour.by ?? '') === name} onClick={() => onChange({ by: name })}>{name || '없음'}</button>)}</div></details>}
    {wrongStops && <p className="course-wrong" role="alert">{wrongStops}</p>}
    <details className="course-places" open={unfolded} onToggle={event => setUnfolded(event.currentTarget.open)}><summary>{`장소 ${tour.stops.length}곳` + (own || original ? '' : ' · 바꿈')}</summary>
      <ol className="course-stops">{tour.stops.map((stop, at) => <li key={stop.name}><span>{`${at + 1}. ${stop.name}`}</span>
        <button type="button" className="course-step" aria-label={stop.name + ' 위로'} disabled={!at} onClick={() => moveStop(at - 1)}>↑</button>
        <button type="button" className="course-step" aria-label={stop.name + ' 아래로'} disabled={at === tour.stops.length - 1} onClick={() => moveStop(at)}>↓</button>
        <button type="button" aria-label={stop.name + ' 빼기'} onClick={() => onChange({ stops: tour.stops.filter(one => one !== stop) })}>빼기</button>
        {walk(tour.stops[at - 1], stop)}</li>)}</ol>
      <div className="course-choices"><button type="button" aria-pressed={adding} onClick={onAdd}>장소 더하기</button>
        {!own && <button type="button" disabled={original} onClick={onOriginal}>자치구 순서로</button>}</div>
    </details>
  </li>
}
