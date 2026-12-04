'use client'

import type { ReactNode } from 'react'
import { distanceLabel, metersBetween, type Spot } from './distance'
import { usePosition } from './use-position'

/** The course list, ordered by how close each first photo point is once the position is known. */
export function NearestFirst({ courses }: { courses: { id: string; start?: Spot; card: ReactNode }[] }) {
  const { following, reading, start } = usePosition()
  const here = reading && typeof reading === 'object' ? reading.coords : null
  const rows = courses.map(course => ({ ...course, meters: here && course.start ? metersBetween(here, course.start) : Infinity }))
  if (here) rows.sort((a, b) => a.meters - b.meters || 0)
  return <>
    {!following && courses.length > 2 && <button type="button" className="secondary wide" onClick={start}>가까운 코스부터 보기</button>}
    {following && !here && <p className="distance">{reading === 'denied' ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 켜세요.' : '현재 위치를 찾는 중입니다.'}</p>}
    <ul className="courses">{rows.map(({ id, card, meters }) => <li key={id}>
      {card}{Number.isFinite(meters) && <p className="away">여기서 {distanceLabel(meters)}</p>}
    </li>)}</ul>
  </>
}
