'use client'

import { useState, type ReactNode } from 'react'
import { courseRegions } from './course-notes'
import { distanceLabel, metersBetween, type Spot } from './distance'
import { usePosition } from './use-position'

export type ListedCourse = { id: string; card: ReactNode; state: 'started' | 'new' | 'done' | 'ended'; region?: string; start?: Spot; minutes?: number }

const byState = { started: 0, new: 1, done: 2, ended: 2 }, shown = 5

/** Started courses first and finished ones last, then the nearest, the easiest or the recorded order. */
export function CoursePicker({ courses }: { courses: ListedCourse[] }) {
  const { following, reading, start } = usePosition()
  const [region, setRegion] = useState('')
  const [easy, setEasy] = useState(false)
  const [all, setAll] = useState(false)
  const here = reading && typeof reading === 'object' ? reading.coords : null
  const near = following && !easy
  const rows = courses.filter(course => !region || course.region === region)
    .map(course => ({ ...course, meters: here && course.start ? metersBetween(here, course.start) : Infinity }))
    .sort((a, b) => byState[a.state] - byState[b.state]
      || (easy ? (a.minutes ?? Infinity) - (b.minutes ?? Infinity) : a.meters - b.meters) || 0)
  const visible = all || region || rows.length <= shown + 1 ? rows.length : shown
  return <>
    {courses.length > shown && <div className="city">
      <img src="/maps/city.webp" width={760} height={681} alt="경기도 광주시 지도" loading="lazy" />
      {Object.entries(courseRegions).map(([name, at]) => {
        const count = courses.filter(course => course.region === name).length
        return count > 0 && <button key={name} type="button" className="secondary" aria-pressed={region === name}
          style={{ left: at.left + '%', top: at.top + '%' }} onClick={() => setRegion(region === name ? '' : name)}>{name} {count}</button>
      })}
    </div>}
    {courses.length > 2 && <div className="pair">
      <button type="button" className="secondary" aria-pressed={near} onClick={() => { setEasy(false); start() }}>가까운 순</button>
      <button type="button" className="secondary" aria-pressed={easy} onClick={() => setEasy(!easy)}>쉬운 순</button>
    </div>}
    {near && !here && <p className="distance">{reading === 'denied' ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 켜세요.' : '현재 위치를 찾는 중입니다.'}</p>}
    <ul className="courses">{rows.map(({ id, card, state, meters }, index) => <li key={id} className={state} hidden={index >= visible}>
      {card}{Number.isFinite(meters) && <p className="away">여기서 {distanceLabel(meters)}</p>}
    </li>)}</ul>
    {visible < rows.length && <button type="button" className="secondary wide" onClick={() => setAll(true)}>코스 {rows.length - visible}개 더 보기</button>}
  </>
}
