import { durationLabel } from '@/shared/ui/quest-time'
import { courseNotes } from './course-notes'
import { approvalRadius, distanceLabel, metersPerMinute } from './distance'
import { Icon } from '@/shared/ui/Icon'
import { stillFile } from './place-still'

const minutesPerPlace = 2

export function courseMinutes(title: string | null, places: number) {
  const note = courseNotes[title ?? '']
  return note && Math.round((note.meters / metersPerMinute + places * minutesPerPlace) / 5) * 5
}

export const courseLevel = (minutes: number) => minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움'

/** Length, time and difficulty. Courses made in the operator screens only have a place count. */
export function CourseFacts({ title, places }: { title: string | null; places: number }) {
  const note = courseNotes[title ?? '']
  if (!note) return <ul className="facts"><li><Icon name="place" />장소 {places}곳</li></ul>
  const minutes = courseMinutes(title, places)!
  return <ul className="facts">
    <li><Icon name="place" /><span className="sr">장소 </span>{places}곳</li><li><Icon name="walk" /><span className="sr">거리 </span>{distanceLabel(note.meters)}</li>
    <li><Icon name="clock" /><span className="sr">예상 시간 </span>{durationLabel(minutes * 60)}</li><li><Icon name="hill" /><span className="sr">난이도 </span>{courseLevel(minutes)}</li>
  </ul>
}

/** The course in one sentence for link previews and search: where, how many places, and the numbers on its card. */
export function courseSummary(title: string | null, places: number) {
  const note = courseNotes[title ?? ''], minutes = courseMinutes(title, places)
  return `경기도 광주시에서 장소 ${places}곳을 걸어서 찾아가 사진을 찍는 코스입니다.` + (note && minutes ? ` 거리 ${distanceLabel(note.meters)}, 예상 시간 ${durationLabel(minutes * 60)}, 난이도 ${courseLevel(minutes)}.` : '')
    + (note?.untimed ? ' 미션에 제한 시간이 없습니다.' : '')
}

/** The course map with its numbered photo points, 1200 by 630, made by db/places/build_share.mjs. */
export function courseShareImage(title: string | null) {
  const note = courseNotes[title ?? '']
  return { url: note ? '/share/' + note.map + '.jpg' : '/share.jpg', width: 1200, height: 630, alt: (title ?? 'LocationQuest') + ' 코스 지도' }
}

export function courseMapFile(title: string | null, small = false) {
  const note = courseNotes[title ?? '']
  return note ? '/maps/' + note.map + (small ? '-small.webp' : '.webp') : stillFile()
}

export function CourseMap({ title }: { title: string | null }) {
  return <img className="still" src={courseMapFile(title, true)} width={96} height={96} alt="" loading="lazy" />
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

export function HowTo({ title }: { title?: string | null }) {
  return <ol className="steps">
    <li><Icon name="walk" />경기도 광주시에서 장소를 찾아갑니다.</li>
    <li><Icon name="clock" />{courseNotes[title ?? '']?.untimed ? '이 코스의 미션에는 제한 시간이 없습니다.' : '장소 가까이에서 미션을 수락하면 제한 시간이 시작됩니다.'}</li>
    <li><Icon name="camera" />촬영 지점 {approvalRadius}m 안에서 미션에 나온 것을 찍습니다.</li>
    <li><Icon name="star" />성공하면 점수를 받고 장소를 모읍니다.</li>
  </ol>
}
