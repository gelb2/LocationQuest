import { durationLabel } from '@/shared/ui/quest-time'
import { courseNotes } from './course-notes'
import { approvalRadius, distanceLabel, metersPerMinute } from './distance'
import { PlaceStill, stillFile } from './place-still'
import { placeStills } from './place-stills'

const minutesPerPlace = 2

export function courseMinutes(title: string | null, places: number) {
  const note = courseNotes[title ?? '']
  return note && Math.round((note.meters / metersPerMinute + places * minutesPerPlace) / 5) * 5
}

/** Length, time and difficulty. Courses made in the operator screens only have a place count. */
export function CourseFacts({ title, places }: { title: string | null; places: number }) {
  const note = courseNotes[title ?? '']
  if (!note) return <p className="facts">장소 {places}곳</p>
  const minutes = courseMinutes(title, places)!
  const level = minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움'
  return <p className="facts">장소 {places}곳 · {distanceLabel(note.meters)} · 약 {durationLabel(minutes * 60)} · {level}</p>
}

export function courseMapFile(title: string | null, small = false) {
  const note = courseNotes[title ?? '']
  return note ? '/maps/' + note.map + (small ? '-small.webp' : '.webp') : stillFile()
}

/** All photo points of a recorded course on the street map. */
export function CourseMap({ title, small }: { title?: string | null; small?: boolean }) {
  return <img className="still" src={courseMapFile(title ?? null, small)} width={960} height={520}
    alt={small ? '' : '코스의 촬영 지점 지도'} loading={small ? 'lazy' : undefined} />
}

/** The first place in 3D where there is one, otherwise the map. */
export function CourseCover({ title }: { title?: string | null }) {
  const cover = courseNotes[title ?? '']?.cover
  return cover && placeStills[cover] ? <PlaceStill place={cover} /> : <CourseMap title={title} />
}

const listed = Object.keys(courseNotes)

/** Recorded courses first and in their recorded order, then the ones operators made. */
export function byListing(a: { title: string | null }, b: { title: string | null }) {
  const rank = (title: string | null) => (listed.indexOf(title ?? '') + 1) || listed.length + 1
  return rank(a.title) - rank(b.title)
}

export function courseName(course: { id: string; title: string | null }) {
  return course.title ?? listed.find(title => courseNotes[title].runId === course.id) ?? '코스 ' + course.id.slice(0, 8)
}

export function courseSpot(title: string | null) {
  const note = courseNotes[title ?? '']
  return { start: note?.start, region: note?.region }
}

/** One recorded course a day, the same for everyone. The next one steps in when it is already joined. */
export function courseOfTheDay<Course extends { title: string | null }>(open: Course[], today: string) {
  const first = Date.parse(today) / 86_400_000 % listed.length
  return [...listed.slice(first), ...listed.slice(0, first)].map(title => open.find(course => course.title === title)).find(Boolean) ?? open[0]
}

export function HowTo() {
  return <ol className="steps">
    <li>미션을 수락하면 제한 시간이 시작됩니다.</li>
    <li>촬영 지점 {approvalRadius}m 안에서 표지판을 찍습니다.</li>
    <li>성공하면 장소와 시험 점수가 기록에 남습니다.</li>
  </ol>
}
