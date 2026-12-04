import type { ReactNode } from 'react'
import { courseBoards } from './course-boards'
import { courseMapFile, courseName } from './course'
import { Fog } from './fog'

// Where a photo can be pinned on the board, and the part of it that the photo covers.
const corners = [['left', 0, 53, 52, 100], ['right', 47, 100, 52, 100], ['left upper', 0, 53, 0, 48], ['right upper', 47, 100, 0, 48]] as const

/**
 * The course as a game board. Places already found are green and the first one left is yellow.
 * With `found` the rest of the map is dark. `just` is the place found a moment ago: the light moves on from it, and
 * `children` are pinned where they cover neither that place nor the next one.
 */
export function CourseBoard({ course, found, just, ended, children }: {
  course: { id: string; title: string | null }; found?: string[]; just?: string; ended?: boolean; children?: ReactNode
}) {
  const name = courseName(course), spots = Object.entries(courseBoards[name] ?? {})
  const next = ended ? undefined : spots.find(([place]) => !found?.includes(place))?.[0]
  const lit = (...places: (string | undefined)[]) => spots.filter(([place]) => places.includes(place)).map(([, at]) => at)
  const free = corners.find(([, west, east, north, south]) => !lit(just, next).some(([left, top]) => left > west && left < east && top > north && top < south)) ?? corners[0]
  const frame = { columns: 66, rows: 62, reach: 11 }
  return <div className="board">
    <img src={spots.length ? courseMapFile(name) : '/maps/city.webp'} width={264} height={250} alt="코스 지도" />
    {found && next && <Fog lit={lit(...found, next)} {...frame} />}
    {found && next && just && <Fog old lit={lit(...found)} {...frame} />}
    {spots.map(([place, [left, top]], index) => <i key={place} className={'pin ' + (found?.includes(place) ? 'found' : place === next ? 'next' : '')}
      style={{ left: left + '%', top: top + '%' }}><b>{found?.includes(place) ? '✓' : index + 1}</b></i>)}
    {children && <div className={'pinned ' + free[0]}>{children}</div>}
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
