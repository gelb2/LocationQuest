'use client'
import { useState } from 'react'
import { limits, scanSec, tiers } from '@/shared/argos-course/own.mjs'
import { isPoint } from '@/shared/seoul-tours/walk.mjs'
import type { OwnPlace, Tier } from '../contract'
import type { Found } from './draft'
import { NameFields } from './NameFields'

const tierLabel: Record<Tier, string> = { CORE: '멈춰 스캔', PASS_THROUGH: '지나가기', TRANSIT: '지나가기(물결 표식)' }
const readPoint = (text: string) => { const point = text.split(',').map(part => Number(part.trim() || NaN)); return isPoint(point) ? point.map(value => +value.toFixed(6)) : undefined }

export interface PlaceCardProps {
  place: OwnPlace; courses: string[]; found?: Found; picking: boolean; wrong: (field: string) => string | undefined
  onChange: (next: Partial<OwnPlace>) => void; onPick: () => void; onLook: () => void; onRetry: () => void; onRemove: () => void
}

/** 자리에서 가장 가까운 찻길까지의 거리나, 재지 못한 까닭. */
function road({ coords }: OwnPlace, found?: Found) {
  if (!coords) return '자리를 정하면 가장 가까운 찻길까지의 거리를 지도에서 잽니다.'
  if (!found) return '가장 가까운 찻길을 찾는 중입니다.'
  if (found.reason === 'outside') return '서울 밖입니다. 자리를 옮기세요.'
  return found.roadM === undefined ? '지도 자료를 받지 못했습니다.' : `가장 가까운 찻길까지 ${found.roadM.toLocaleString('ko-KR')}m`
}

/** 새 장소 하나. 이름, 자리, 반경, 들르는 법을 고치고, 지우기 전에 어느 코스에서 빠지는지 알린다. */
export function PlaceCard({ place, courses, found, picking, wrong, onChange, onPick, onLook, onRetry, onRemove }: PlaceCardProps) {
  // 적는 동안의 글. 자리로 읽히면 비우고 장소의 값을 보인다.
  const [text, setText] = useState<string>(), [leaving, setLeaving] = useState(false)
  const { id, name, words, tier, coords, radiusM } = place, heading = name || '이름을 적지 않은 장소', error = (field: string) => wrong(`${id}.${field}`)
  const number = (label: string, field: 'radiusM' | 'scanSec', value: number | undefined, [low, high]: number[]) => <label>{label}<input type="number" inputMode="numeric" min={low} max={high} aria-invalid={Boolean(error(field))}
    value={Number.isFinite(value) ? value : ''} onChange={event => onChange({ [field]: event.target.value === '' ? NaN : Number(event.target.value) })} />{error(field) && <span className="course-wrong" role="alert">{error(field)}</span>}</label>
  return <li className="admin-panel course-group" id={'course-' + id}>
    <div className="course-head"><h3>{heading}</h3><span className="course-note">{courses.length ? `${courses.join(', ')}에 들어 있음` : '아직 코스에 넣지 않음'}</span>
      <button type="button" aria-expanded={leaving} onClick={() => setLeaving(!leaving)}>지우기</button></div>
    {leaving && <div className="course-longer" role="alert"><p>{(courses.length ? `이 장소를 지우면 ${courses.join(', ')}에서 빠지고 앞뒤 장소가 바로 이어집니다.` : '이 장소를 쓰는 코스는 없습니다.') + ' 저장해야 게임에 나갑니다.'}</p>
      <div className="course-choices"><button type="button" className="course-primary" onClick={onRemove}>이 장소 지우기</button><button type="button" onClick={() => setLeaving(false)}>그대로 두기</button></div></div>}
    <NameFields id={id} name={name} words={words} wrong={wrong} onChange={onChange} />
    <div className="argos-tongues">
      <label>위도와 경도<input type="text" value={text ?? (coords ? `${coords.lat}, ${coords.lng}` : '')} placeholder="37.565858, 126.972705" aria-invalid={Boolean(error('coords'))}
        onChange={event => { const point = readPoint(event.target.value); setText(event.target.value); onChange({ coords: point && { lat: point[0], lng: point[1] } }) }} onBlur={() => { if (coords) setText(undefined) }} />
        {error('coords') && <span className="course-wrong" role="alert">{error('coords')}</span>}</label>
      {number('반경(m)', 'radiusM', radiusM, limits.radiusM)}
    </div>
    <div className="course-choices">
      <button type="button" aria-pressed={picking} onClick={() => { setText(undefined); onPick() }}>{picking ? '지도에서 자리를 누르세요' : '지도에서 고르기'}</button>
      <button type="button" disabled={!coords} onClick={onLook}>지도에서 보기</button>
      {coords && found?.reason === 'lost' && <button type="button" onClick={onRetry}>다시 재기</button>}
    </div>
    <p className={found?.reason ? 'course-wrong' : 'course-note'} role="status">{road(place, found)}</p>
    <div className="course-choices" role="group" aria-label="들르는 법">{tiers.map(kind => <button type="button" key={kind} aria-pressed={tier === kind} onClick={() => onChange({ tier: kind })}>{tierLabel[kind]}</button>)}</div>
    {tier === 'CORE' && <div className="course-seconds">{number('스캔 시간(초)', 'scanSec', place.scanSec ?? scanSec, limits.scanSec)}</div>}
  </li>
}
