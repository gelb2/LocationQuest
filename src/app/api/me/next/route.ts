import { courseFinished } from '@/entities/quest/contract'
import { byListing, courseName } from '@/entities/quest/course'
import { remainingSpots } from '@/entities/quest/journey.server'
import { ownedQuest, participantOverview } from '@/entities/quest/web.server'
import { unjoinedCourses } from '@/features/anonymous-account/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The mission in progress, the course named by `run`, the one to go on with, or one to start, so the game map can lead there. */
export async function GET(request: Request) {
  try {
    const actor = await readActor()
    const lists = actor && await participantOverview(actor.accountId)
    const { quests, courses: joined, walked } = lists || { quests: [], courses: [], walked: [] as string[] }
    const open = quests.find(quest => quest.state === 'issued' || quest.state === 'needs_resubmission')
    const mission = open && actor && await ownedQuest(actor.accountId, open.id)
    const run = new URL(request.url).searchParams.get('run')
    const going = joined.sort(byListing).filter(course => !walked.includes(course.id) && !courseFinished(course.places, course.done, course.skipped))
    const courses = mission ? [] : [...going, ...(await unjoinedCourses(lists?.joined ?? [])).sort(byListing), ...joined]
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
