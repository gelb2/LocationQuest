'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/shared/ui/Link'
import { cityMap, courseRegions } from './course-notes'
import { distanceLabel, metersBetween, type Spot } from './distance'
import { FactList, type FactLabels } from './fact-list'
import { PersonalMark } from './personal-mark'
import { roughPosition } from './position'
import { Steps } from './steps'

/**
 * A course card as data. The page sends only these fields and the card is drawn here, so the screen data a phone receives
 * carries each card once as a few values instead of its whole markup. A started course has `found`, a new one `facts`.
 */
export type ListedCourse = {
  id: string; name: string; image: string; state: 'started' | 'new' | 'done' | 'ended'; region?: string; start?: Spot; minutes?: number
  places: number; found?: number; personal?: true; facts?: FactLabels; today?: true
}

const byState = { started: 0, new: 1, done: 2, ended: 2 }, shown = 5

/** Started courses first and finished ones last, then the nearest, the easiest or the recorded order. */
export function CoursePicker({ courses, near: wanted = '' }: { courses: ListedCourse[]; near?: string }) {
  const [here, setHere] = useState<Spot | 'asking' | 'unknown' | null>(null)
  const [region, setRegion] = useState(wanted in courseRegions ? wanted : '')
  const [easy, setEasy] = useState(false)
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const near = here !== null && !easy

  async function locate() {
    setEasy(false)
    setHere('asking')
    const found = await roughPosition()
    setHere(found && found !== 'silent' ? found : 'unknown')
  }
  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' }).then(state => state.state === 'granted' && void locate(), () => undefined)
  }, [])

  const rows = courses.filter(course => !region || course.region === region)
    .map(course => ({ ...course, meters: here && typeof here === 'object' && course.start ? metersBetween(here, course.start) : Infinity }))
    .sort((a, b) => byState[a.state] - byState[b.state]
      || (easy ? (a.minutes ?? Infinity) - (b.minutes ?? Infinity) : a.meters - b.meters) || 0)
  const visible = all || region || rows.length <= shown + 1 ? rows.length : shown
  return <>
    {courses.length > shown && <div className="city">
      <img src="/maps/city.webp" width={cityMap.width} height={cityMap.height} alt="경기도 광주시 지도" loading="lazy" />
      {/* Top to bottom as on the map, so Tab and screen readers meet the buttons in the order they appear. */}
      {Object.entries(courseRegions).sort(([, a], [, b]) => a.top - b.top).map(([name, at]) => {
        const count = courses.filter(course => course.region === name).length
        return count > 0 && <button key={name} type="button" className="secondary" aria-pressed={region === name} aria-label={`${name} ${count}개 코스`}
          style={{ left: at.left + '%', top: at.top + '%' }} onClick={() => setRegion(region === name ? '' : name)}>{name} {count}</button>
      })}
    </div>}
    {courses.length > 2 && <div className="pair">
      <button type="button" className="secondary" aria-pressed={near} onClick={locate}>가까운 순</button>
      <button type="button" className="secondary" aria-pressed={easy} onClick={() => setEasy(!easy)}>쉬운 순</button>
    </div>}
    {here === 'asking' && <p className="distance">현재 위치를 찾는 중입니다.</p>}
    {near && here === 'unknown' && <p className="distance">현재 위치를 확인하지 못했습니다. 브라우저 설정에서 위치를 켜세요.</p>}
    {/* Courses not joined yet are drawn only on screen; the rest come with `코스 … 더 보기` or a region. Joined ones are few and stay in the page, folded. */}
    <ul ref={list} className="courses">{rows.map((row, index) => (index < visible || row.state !== 'new') && <li key={row.id} className={row.state} hidden={index >= visible}>
      <CourseCard course={row} />{Number.isFinite(row.meters) && <p className="away">여기서 {distanceLabel(row.meters)}</p>}
    </li>)}</ul>
    {visible < rows.length && <button type="button" className="secondary wide" onClick={() => {
      // The button goes away, so the keyboard and screen readers go on from the first card it brought.
      setAll(true)
      requestAnimationFrame(() => list.current?.querySelectorAll<HTMLAnchorElement>('.cover')[visible]?.focus())
    }}>코스 {rows.length - visible}개 더 보기</button>}
  </>
}

function CourseCard({ course }: { course: ListedCourse }) {
  return <>
    <img className="still" src={course.image} width={96} height={96} alt="" loading="lazy" />
    <div><h3><Link className="cover" href={'/runs/' + course.id}>{course.name}</Link></h3>
      {course.found === undefined ? <>
        <FactList places={course.places} label={course.facts} />
        {course.today && <p className="today">오늘의 코스</p>}
      </> : <>
        <Steps name={course.name} done={course.found} places={course.places} />
        {course.personal && <PersonalMark />}
      </>}
    </div>
  </>
}
