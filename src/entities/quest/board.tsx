import type { ReactNode } from 'react'
import { courseBoards } from './course-boards'
import { courseMapFile, courseName } from './course'

/** The course as a game board. Places already found are green and the first one left is yellow. */
export function CourseBoard({ course, found = [], ended }: { course: { id: string; title: string | null }; found?: string[]; ended?: boolean }) {
  const name = courseName(course), spots = Object.entries(courseBoards[name] ?? {})
  const next = ended ? undefined : spots.find(([place]) => !found.includes(place))?.[0]
  return <div className="board">
    <img src={spots.length ? courseMapFile(name) : '/maps/city.webp'} width={264} height={250} alt="코스 지도" />
    {spots.map(([place, [left, top]], index) => <i key={place} className={'pin ' + (found.includes(place) ? 'found' : place === next ? 'next' : '')}
      style={{ left: left + '%', top: top + '%' }}><b>{found.includes(place) ? '✓' : index + 1}</b></i>)}
  </div>
}

/** One diamond for every place of the course. */
export function Steps({ name, done, places, children }: { name: string; done: number; places: number; children?: ReactNode }) {
  return <div className="steps-done">
    <p>{children ?? `장소 ${places}곳 중 ${done}곳 찾음`}</p>
    <progress max={places || 1} value={done} aria-label={name + ' 진행'} />
    <div aria-hidden="true">
      {Array.from({ length: Math.min(places, 24) }, (_, index) => <i key={index} className={index < done ? 'on' : undefined} />)}
    </div>
  </div>
}
