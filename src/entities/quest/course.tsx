import { courseNotes } from './course-notes'
import { distanceLabel, metersPerMinute } from './distance'
import { durationLabel } from '@/shared/ui/quest-time'

const minutesPerPlace = 2

/** Length, time and difficulty. Courses made in the operator screens only have a place count. */
export function CourseFacts({ id, places }: { id: string; places: number }) {
  const note = courseNotes[id]
  if (!note) return <p className="facts">장소 {places}곳</p>
  const minutes = Math.round((note.meters / metersPerMinute + places * minutesPerPlace) / 5) * 5
  const level = minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움'
  return <p className="facts">장소 {places}곳 · {distanceLabel(note.meters)} · 약 {durationLabel(minutes * 60)} · {level}</p>
}

export function courseCover(id: string) {
  return courseNotes[id]?.cover
}

const listed = Object.keys(courseNotes)

/** Recorded courses first and in their recorded order, then the ones operators made. */
export function byListing(a: { id: string }, b: { id: string }) {
  const rank = (id: string) => (listed.indexOf(id) + 1) || listed.length + 1
  return rank(a.id) - rank(b.id)
}
