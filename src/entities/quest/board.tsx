import type { ReactNode } from 'react'
import type { QuestState } from './contract'
import { courseBoards } from './course-boards'
import { courseMapFile, courseName } from './course'
import { Fog } from './fog'

// Where a photo can be pinned on the board, and the part of it that the photo covers.
const corners = [['left', 0, 53, 52, 100], ['right', 47, 100, 52, 100], ['left upper', 0, 53, 0, 48], ['right upper', 47, 100, 0, 48]] as const

/**
 * The course as a game board. Places already found are green and the next one is yellow.
 * With `steps`, the missions given so far, the rest of the map is dark. `offered` is the next place when it is known. `just` is the place found a moment ago: the light moves on from it, and
 * `children` are pinned where they cover neither that place nor the next one.
 */
export function CourseBoard({ course, steps, offered, just, ended, children }: {
  course: { id: string; title: string | null }; steps?: { place: string; state: QuestState }[]; offered?: string; just?: string; ended?: boolean; children?: ReactNode
}) {
  const name = courseName(course), spots = Object.entries(courseBoards[name] ?? {})
  const found = steps?.filter(step => step.state === 'approved').map(step => step.place)
  const given = spots.map(([place]) => steps?.find(step => step.place === place)?.state)
  const next = ended ? undefined : offered ?? (spots[given.indexOf('issued')] ?? spots[given.findLastIndex(Boolean) + 1] ?? spots[given.indexOf('expired')])?.[0]
  const lit = (...places: (string | undefined)[]) => spots.filter(([place]) => places.includes(place)).map(([, at]) => at)
  const free = corners.find(([, west, east, north, south]) => !lit(just, next).some(([left, top]) => left > west && left < east && top > north && top < south)) ?? corners[0]
  const frame = { columns: 66, rows: 62, reach: 11 }
  return <div className="board">
    <img src={spots.length ? courseMapFile(name) : '/maps/city.webp'} width={264} height={250} alt={name + ' 코스 지도'} />
    {found && next && <Fog lit={lit(...found, next)} {...frame} />}
    {found && just && <Fog old lit={lit(...found)} {...frame} />}
    {spots.map(([place, [left, top]], index) => <i key={place} aria-hidden="true" className={'pin ' + (found?.includes(place) ? 'found' : place === next ? 'next' : '')}
      style={{ left: left + '%', top: top + '%' }}><b>{found?.includes(place) ? '✓' : index + 1}</b></i>)}
    {children && <div className={'pinned ' + free[0]}>{children}</div>}
  </div>
}

/** True when the course has a drawn board. Courses made in the operator screens or by a participant's AI have none. */
export const hasBoard = (course: { id: string; title: string | null }) => Boolean(courseBoards[courseName(course)])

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
