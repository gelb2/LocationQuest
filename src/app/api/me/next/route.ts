import { fullGame } from '@/shared/service'
import { ownPersonalCourse } from '@/entities/quest/server/personal-places'
import { courseFinished } from '@/entities/quest/contract'
import { byListing, courseName } from '@/entities/quest/course'
import { remainingSpots } from '@/entities/quest/journey.server'
import { ownedQuest, participantOverview } from '@/entities/quest/web.server'
import { openCourses } from '@/features/anonymous-account/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The mission in progress, the course named by `run`, the one to go on with, or one to start, so the game map can lead there. */
export async function GET(request: Request) {
  try {
    const actor = await readActor()
    // While the game is paused the map leads only back to the participant's own course it was opened from (src/shared/service.ts).
    if (!fullGame()) {
      const run = new URL(request.url).searchParams.get('run'), own = actor && run && /^[0-9a-f-]{36}$/u.test(run) && await ownPersonalCourse(actor.accountId, run)
      // `service` tells the map to draw the paused site's header and to leave out the course link when there is none.
      return json(own ? { service: true, title: own.name, label: '코스 보기', href: '/runs/' + run, spots: own.places.map(({ latitude, longitude }) => ({ latitude, longitude })) } : { service: true, spots: [] })
    }
    const lists = actor && await participantOverview(actor.accountId)
    const { quests, courses: joined, walked } = lists || { quests: [], courses: [], walked: [] as string[] }
    const open = quests.find(quest => quest.state === 'issued' || quest.state === 'needs_resubmission')
    const mission = open && actor && await ownedQuest(actor.accountId, open.id)
    const run = new URL(request.url).searchParams.get('run')
    const going = joined.sort(byListing).filter(course => !walked.includes(course.id) && !courseFinished(course.places, course.done, course.skipped))
    const courses = mission ? [] : [...going, ...(await openCourses(actor?.accountId ?? null)).sort(byListing), ...joined]
    const course = courses.find(item => item.id === run) ?? courses[0]
    return json({
      ...(mission ? { title: mission.place, label: '미션 열기', href: '/quests/' + mission.issueId, spot: mission.spot }
        : course && { title: courseName(course), label: going.some(item => item.id === course.id) ? '다음 미션 보기' : '코스 보기', href: '/runs/' + course.id }),
      spots: course ? await remainingSpots(actor?.accountId ?? null, course.id) : [],
    })
  } catch (error) {
    return errorResponse(error)
  }
}
