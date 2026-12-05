import 'server-only'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { courseFacts, coursePath, factLabels, themeCounts, themes } from '@/entities/quest/course-facts'
import { courseNotes, courseRegions } from '@/entities/quest/course-notes'
import {
  createPersonalCourse, joinOpenProgram, mcpCourses, nextMission, personalLimits, PersonalRefusal, placeAreas, placesIn,
  type McpCourse, type PersonalMeasure,
} from '@/entities/quest/web.server'

// The participant's course tools. The numbers are the course card's, from the course facts module; the AI's own names and numbers
// are never used, courses come by ID only. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)

const regions = Object.keys(courseRegions) as [string, ...string[]]
// Course IDs are any UUID-shaped value, as the app's routes take them (some are md5 based, not RFC 4122).
const courseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u)
const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const minutesOf = (seconds: number) => Math.ceil(seconds / 60)
// The largest integer marks a mission without a time limit.
const untimedSeconds = 2147483647

/** What a tool says about a course, as its card does. Joined courses add the account's progress. */
function described(origin: string, course: McpCourse) {
  const facts = courseFacts(course.title, course.places), label = factLabels(facts)
  return {
    id: course.id, name: course.title ?? '코스 ' + course.id.slice(0, 8), region: courseNotes[course.title ?? '']?.region ?? null,
    places: course.places, meters: facts.meters ?? null, distance: label.distance ?? null, minutes: facts.minutes ?? null,
    time: label.time ?? null, level: facts.level ?? null, untimed: facts.untimed, themes: themeCounts(course.kinds),
    joined: course.joined, ...(course.joined && { found: course.done, skipped: course.skipped, left: course.places - course.done - course.skipped }),
    address: origin + coursePath(course.id),
  }
}

/** A refusal: the code, what was rejected, what the server measured, and one line on what to do next. Nothing was written. */
const failed = (code: string, text: string, extra: Record<string, unknown> = {}) =>
  ({ isError: true, structuredContent: { code, ...extra }, content: [{ type: 'text' as const, text }] })
const unknownCourse = (id: string) => failed('UNKNOWN_COURSE', '그 ID의 코스가 없습니다. find_courses가 돌려준 courseId만 쓰세요.', { rejected: { courseId: id } })
/** For ChatGPT: the OAuth scopes each tool needs, as the challenge would name them. */
const secured = (...scopes: string[]) => ({ securitySchemes: [{ type: 'oauth2', scopes }] })
const answered = (value: Record<string, unknown>, text: string) => ({ structuredContent: value, content: [{ type: 'text' as const, text }] })

async function oneCourse(accountId: string, id: string) {
  const [course] = await mcpCourses(accountId, id)
  return course
}

const refusalText: Record<PersonalRefusal['code'], string> = {
  UNKNOWN_PLACE: '공개 장소가 아닌 ID가 있습니다. find_places가 돌려준 장소 ID로 다시 보내세요.',
  UNVERIFIED_FEATURE: '현장 확인하지 않은 특징이 있습니다. find_places가 돌려준 특징 ID만 쓰거나 빼고 보내세요.',
  RULE_FAILED: '코스 규칙에 맞지 않습니다. blockers의 이유를 고친 계획으로 다시 보내세요.',
  DAILY_LIMIT: `개인 코스는 하루 ${personalLimits.daily}개까지 만듭니다. 내일 다시 만드세요.`, ACCOUNT_CLOSED: '닫은 계정입니다.',
}

/**
 * join_course and create_personal_course are listed for every token; calling them without quest:join or course:personal gets
 * 403 insufficient_scope before they run. `client` is the AI host's registered name, kept with a personal course.
 */
export function registerCourseTools(server: McpServer, origin: string, accountId: string, client: string, measure: PersonalMeasure) {
  server.registerTool('find_courses', {
    title: '코스 찾기',
    description: '누구나 참가하는 코스와 참가한 코스를 지역·시간·난이도·테마로 찾습니다(10개까지). 장소 수·거리·예상 시간·난이도는 게임의 코스 카드와 같은 값입니다.',
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({
      region: z.enum(regions).optional(), maxMinutes: z.number().int().min(10).max(600).optional(),
      level: z.enum(['쉬움', '보통', '어려움']).optional(), untimed: z.boolean().optional(), theme: z.enum(themes).optional(),
    }),
    annotations: read,
  }, async ({ region, maxMinutes, level, untimed, theme }) => {
    const found = (await mcpCourses(accountId)).map(course => described(origin, course)).filter(course =>
      (!region || course.region === region) && (maxMinutes === undefined || (course.minutes !== null && course.minutes <= maxMinutes))
      && (!level || course.level === level) && (untimed === undefined || course.untimed === untimed)
      && (!theme || (course.themes[theme] ?? 0) > 0)).slice(0, 10)
    return answered({ courses: found }, found.length
      ? found.map(course => [course.name, course.places + '곳', course.distance, course.time, course.level].filter(Boolean).join(' · ')).join('\n')
      : '조건에 맞는 코스가 없습니다.')
  })

  server.registerTool('get_course', {
    title: '코스 읽기',
    description: '코스 하나의 장소 수·거리·예상 시간·난이도와 게임 주소를 읽습니다. 참가한 코스는 찾은 장소와 남은 수, 지금 받을 미션의 장소를 함께 읽습니다. find_courses가 돌려준 courseId만 쓰세요.',
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ courseId }),
    annotations: read,
  }, async ({ courseId: id }) => {
    const course = await oneCourse(accountId, id)
    if (!course) return unknownCourse(id)
    const value: Record<string, unknown> = described(origin, course)
    if (course.joined) {
      const next = await nextMission(accountId, course.id)
      value.next = !next ? null : next.open ? { open: true }
        : { open: false, place: next.place, limitMinutes: next.seconds >= untimedSeconds ? null : minutesOf(next.seconds), retry: next.retry }
    }
    return answered(value, [value.name, value.address].join('\n'))
  })

  server.registerTool('check_plan', {
    title: '시간 안에 끝나는지 계산',
    description: '코스를 정한 시간 안에 마칠 수 있는지 서버가 계산합니다. 아무것도 저장하지 않습니다. find_courses가 돌려준 courseId만 쓰세요.',
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ courseId, maxMinutes: z.number().int().min(1).max(1440) }),
    annotations: read,
  }, async ({ courseId: id, maxMinutes }) => {
    const course = await oneCourse(accountId, id)
    if (!course) return unknownCourse(id)
    const facts = courseFacts(course.title, course.places), left = course.remainingSeconds.length
    const untimed = facts.untimed || course.remainingSeconds.some(seconds => seconds >= untimedSeconds)
    const limitMinutes = untimed ? null : course.remainingSeconds.reduce((sum, seconds) => sum + minutesOf(seconds), 0)
    // The whole course is the card's walking estimate. Partway through, the server knows only the limits of the missions left,
    // each the walk from the place before plus five minutes, so their sum bounds the time left.
    const fresh = left === course.places && facts.minutes !== undefined
    const expected = left === 0 ? 0 : fresh ? facts.minutes! : limitMinutes
    const reasons = left === 0 ? ['FINISHED'] : expected === null ? ['UNTIMED_PARTWAY'] : expected > maxMinutes ? ['OVER_TIME'] : []
    const value = {
      courseId: course.id, maxMinutes, fits: expected === null ? null : expected <= maxMinutes, expectedMinutes: expected,
      basis: left === 0 ? 'finished' : fresh ? 'course' : 'limits_left', left, limitMinutesLeft: limitMinutes, untimed, reasons,
      address: origin + coursePath(course.id),
    }
    const text = expected === null ? '제한 시간이 없는 코스라 남은 시간을 계산하지 않습니다.'
      : `예상 ${expected}분 · 요청 ${maxMinutes}분 · ${value.fits ? '시간 안에 끝납니다.' : '시간을 넘습니다.'}`
    return answered(value, text)
  })

  server.registerTool('join_course', {
    title: '코스 참가',
    description: '누구나 참가하는 코스에 참가합니다. 미션은 받지 않습니다. 게임 주소를 열고 장소 가까이에서 미션을 수락하세요. find_courses가 돌려준 courseId만 쓰세요.',
    _meta: secured('quest:read', 'quest:join'),
    inputSchema: z.strictObject({ courseId }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ courseId: id }) => {
    const course = await oneCourse(accountId, id)
    if (!course) return unknownCourse(id)
    const already = course.joined
    if (!already && !await joinOpenProgram(accountId, course.programId)) return unknownCourse(id)
    const value = { courseId: course.id, joined: true, already, address: origin + coursePath(course.id) }
    return answered(value, (already ? '이미 참가한 코스입니다.' : '참가했습니다.') + ' 게임 주소: ' + value.address)
  })

  server.registerTool('find_places', {
    title: '장소 찾기',
    description: '개인 코스에 넣을 수 있는 공개 장소를 찾습니다. 지역 없이 부르면 공개 장소가 있는 지역 목록을, 지역을 주면 그 지역의 장소와 현장 확인한 특징을 돌려줍니다.',
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ areaCode: z.string().regex(/^[a-z0-9-]{1,80}$/u).optional(), kind: z.string().min(1).max(40).optional() }),
    annotations: read,
  }, async ({ areaCode, kind }) => {
    if (!areaCode) {
      const areas = await placeAreas()
      return answered({ areas }, areas.map(area => `${area.areaCode} · ${area.places}곳`).join('\n'))
    }
    const places = await placesIn(areaCode, kind ?? null)
    return answered({ areaCode, places }, places.length ? places.map(place => `${place.name} (${place.kind})`).join('\n') : '공개 장소가 없습니다.')
  })

  server.registerTool('create_personal_course', {
    title: '개인 코스 만들기',
    description: `고른 공개 장소와 순서로 본인만 보는 코스를 만듭니다. 장소 ${personalLimits.fewest}~${personalLimits.most}곳, 한 지역, 버스 정류장은 절반까지, `
      + `걷는 거리 ${personalLimits.shortest}~${personalLimits.longest}m. 거리와 제한 시간은 서버가 계산합니다. 공개 순위·동네 도장·겨루기에는 들어가지 않습니다. `
      + 'find_places가 돌려준 장소·특징 ID만 쓰세요.',
    _meta: secured('quest:read', 'course:personal'),
    inputSchema: z.strictObject({
      stops: z.array(z.strictObject({ placeId: courseId, featureId: courseId.optional() })).min(1).max(30),
      maxMinutes: z.number().int().min(15).max(240).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async plan => {
    try {
      const made = await createPersonalCourse(accountId, client, plan, measure)
      const value = { ...made, address: origin + coursePath(made.runId) }
      return answered(value, (made.outcome === 'existing' ? '같은 요청으로 만든 코스입니다.' : '개인 코스를 만들었습니다.') + ' 게임 주소: ' + value.address)
    } catch (error) {
      if (!(error instanceof PersonalRefusal)) throw error
      return failed(error.code, refusalText[error.code], error.details)
    }
  })
}
