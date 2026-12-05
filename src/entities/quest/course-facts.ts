// 정본: [코스 정책](../../../QUEST-COURSE-CANON.md#코스-정책)
// What a course card shows and what the participant AI tools return, worked out in one place so the screen and the AI say the same thing.
import { durationLabel } from '@/shared/ui/quest-time'
import { courseNotes } from './course-notes'
import { distanceLabel, metersPerMinute } from './distance'

const minutesPerPlace = 2

export type CourseLevel = '쉬움' | '보통' | '어려움'
export const courseLevel = (minutes: number): CourseLevel => minutes <= 45 ? '쉬움' : minutes <= 90 ? '보통' : '어려움'

/** Walking at 63 m a minute plus two minutes a place, to the nearest five minutes. */
export const expectedMinutes = (meters: number, places: number) => Math.round((meters / metersPerMinute + places * minutesPerPlace) / 5) * 5

/** Length, time and difficulty exist only for a course with a walked length; courses made in the operator screens have a place count. */
export type CourseFacts = { places: number; meters?: number; minutes?: number; level?: CourseLevel; untimed: boolean }

export function factsFor({ places, meters, untimed = false }: { places: number; meters?: number; untimed?: boolean }): CourseFacts {
  if (meters === undefined) return { places, untimed }
  const minutes = expectedMinutes(meters, places)
  return { places, meters, minutes, level: courseLevel(minutes), untimed }
}

/** A recorded course's facts from its walked length. */
export function courseFacts(title: string | null, places: number) {
  const note = courseNotes[title ?? '']
  return factsFor({ places, meters: note?.meters, untimed: !!note?.untimed })
}

/** The words the course card shows. */
export function factLabels(facts: CourseFacts) {
  return { places: facts.places + '곳', distance: facts.meters === undefined ? undefined : distanceLabel(facts.meters),
    time: facts.minutes === undefined ? undefined : durationLabel(facts.minutes * 60), level: facts.level }
}

/** The course in one sentence for link previews and search: where, how many places, and the numbers on its card. */
export function courseSummary(title: string | null, places: number) {
  const facts = courseFacts(title, places), label = factLabels(facts)
  return `경기도 광주시에서 장소 ${places}곳을 걸어서 찾아가 사진을 찍는 코스입니다.` + (facts.minutes ? ` 거리 ${label.distance}, 예상 시간 ${label.time}, 난이도 ${label.level}.` : '')
    + (facts.untimed ? ' 미션에 제한 시간이 없습니다.' : '')
}

export const themes = ['물가', '공원', '다리', '문화유산', '도서관'] as const
export type Theme = typeof themes[number]

/** Until the place feature table exists, a theme comes from the place kind alone. Kinds whose name does not say it are left out. */
const kindThemes: Record<string, Theme> = { 섬: '물가', 공원: '공원', 다리: '다리', 성문: '문화유산', 누문: '문화유산', 누각: '문화유산', 사당: '문화유산', 도서관: '도서관' }

/** How many of a course's places belong to each theme, from their kinds. A theme with no place is left out. */
export function themeCounts(kinds: string[]) {
  const counts: Partial<Record<Theme, number>> = {}
  for (const kind of kinds) if (kindThemes[kind]) counts[kindThemes[kind]] = (counts[kindThemes[kind]] ?? 0) + 1
  return counts
}

/** The game's address for a course. The AI tools hand it out; opening it shows the course and, once joined, the next mission. */
export const coursePath = (runId: string) => '/runs/' + runId
