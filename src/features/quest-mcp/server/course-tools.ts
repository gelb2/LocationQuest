import 'server-only'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { cityAt, cityIds } from '@/shared/city'
import { courseFacts, coursePath, factLabels, themeCounts, themes } from '@/entities/quest/course-facts'
import { courseNotes, courseRegions } from '@/entities/quest/course-notes'
import { gameMapAt } from '@/entities/quest/game-map'
import {
  createPersonalCourse, joinOpenProgram, mcpCourses, nextMission, personalLimits, PersonalRefusal, placeAreas, placesIn, publicPlaceIdsByName,
  type McpCourse, type PersonalMeasure,
} from '@/entities/quest/web.server'
import type { TokenActor } from './authorization'
import { planDigest, planHandle, readPlanHandle } from './plan-handle'

// The participant's course tools. The numbers are the course card's, from the course facts module; the AI's own names and numbers
// are never used, courses come by ID only. Every answer has an output schema, and text from the database is cut to the lengths the
// schemas give. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)

const regions = Object.keys(courseRegions) as [string, ...string[]]
/** Gwangju or Seoul. Without it the tools answer for every city, as before Seoul. */
const cityOption = z.enum(cityIds).optional()
const inCity = (city: string | undefined, point: { latitude: number | null; longitude: number | null }) =>
  !city || (point.latitude !== null && point.longitude !== null && cityAt({ latitude: point.latitude, longitude: point.longitude }) === city)
// Course IDs are any UUID-shaped value, as the app's routes take them (some are md5 based, not RFC 4122).
export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u)
const courseId = uuid
export const read = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const minutesOf = (seconds: number) => Math.ceil(seconds / 60)
// The largest integer marks a mission without a time limit.
const untimedSeconds = 2147483647
/** Text from the database, cut to what the output schema allows. */
export const clip = (text: string, most: number) => text.length > most ? text.slice(0, most - 1) + '…' : text
const name = z.string().max(120), address = z.string().max(300)
/** A web address the person can open: every answer carries one (user instruction 2026-12-07). */
export const link = z.string().max(600)
/** Said in every tool's description, so the AI app shows the address with its answer. */
export const showLink = ' 답할 때 결과의 url을 사용자가 누를 수 있는 링크로 함께 보여 주세요.'
/** The 3D map of a recorded course, as the course screen links it; none for a course without a recorded start. */
const courseMap = (origin: string, course: { id: string; title: string | null }) => {
  const start = courseNotes[course.title ?? '']?.start, path = start && gameMapAt(start, { run: course.id })
  return path ? { mapUrl: origin + path } : {}
}

/**
 * Whether a course's name holds every word of a name search, spaces ignored and generic words such as 코스 left out: "경안천 코스" finds
 * 경안천 한 바퀴 and 쌍령동 경안천 걷기.
 */
const generic = new Set(['코스', '걷기', '산책', '길', '루트', '한바퀴'])
function nameMatches(name: string, search: string) {
  const plain = (text: string) => text.replace(/\s+/gu, '').toLowerCase()
  const words = search.split(/\s+/u).map(plain).filter(word => word && !generic.has(word))
  return words.every(word => plain(name).includes(word))
}

/** What a tool says about a course, as its card does. Joined courses add the account's progress. */
function described(origin: string, course: McpCourse) {
  const facts = courseFacts(course.title, course.places), label = factLabels(facts)
  return {
    id: course.id, name: clip(course.title ?? '코스 ' + course.id.slice(0, 8), 120), region: courseNotes[course.title ?? '']?.region ?? null,
    places: course.places, meters: facts.meters ?? null, distance: label.distance ?? null, minutes: facts.minutes ?? null,
    time: label.time ?? null, level: facts.level ?? null, untimed: facts.untimed, themes: themeCounts(course.kinds),
    joined: course.joined, ...(course.joined && { found: course.done, skipped: course.skipped, left: course.places - course.done - course.skipped }),
    address: origin + coursePath(course.id), url: origin + coursePath(course.id), ...courseMap(origin, course),
  }
}
const courseShape = {
  id: uuid, name, region: z.string().max(40).nullable(), places: z.number().int(), meters: z.number().nullable(), distance: z.string().max(40).nullable(),
  minutes: z.number().nullable(), time: z.string().max(40).nullable(), level: z.string().max(10).nullable(), untimed: z.boolean(),
  themes: z.record(z.string(), z.number().int()), joined: z.boolean(), found: z.number().int().optional(), skipped: z.number().int().optional(),
  left: z.number().int().optional(), address, url: link, mapUrl: link.optional(),
}

/** The text of an answer with the address to open on its last line. */
const opened = (text: string, url: unknown) => typeof url === 'string' ? text + '\n열기: ' + url : text
/** A refusal: the code, what was rejected, what the server measured, one line on what to do next and a page to open. Nothing was written. */
export const failed = (code: string, text: string, extra: Record<string, unknown> = {}) =>
  ({ isError: true, structuredContent: { code, ...extra }, content: [{ type: 'text' as const, text: opened(text, extra.url) }] })
/** For ChatGPT: the OAuth scopes each tool needs, as the challenge would name them. */
export const secured = (...scopes: string[]) => ({ securitySchemes: [{ type: 'oauth2', scopes }] })
/**
 * A tool's answer: a short text ending with the address to open, and the same values as JSON in a second text block. MCP asks for the
 * serialized structured content in text too, and Claude hands the model the text only: without it the IDs never reached the model
 * (2026-12-07 iPhone Claude test: create_personal_course got place names).
 */
export const answered = <T extends Record<string, unknown>>(value: T, text: string) =>
  ({ structuredContent: value, content: [{ type: 'text' as const, text: opened(clip(text, 3400), value.url) }, { type: 'text' as const, text: JSON.stringify(value) }] })

async function oneCourse(accountId: string, id: string, paused = false) {
  const [course] = await mcpCourses(accountId, id, paused)
  return course
}

/**
 * Whether the course fits the minutes. Not started: the card's walking estimate. Partway: the limits of the missions left, each the
 * walk from the place before plus five minutes, so their sum bounds the time left. An untimed course partway is not worked out.
 */
function planFor(origin: string, course: McpCourse, maxMinutes: number) {
  const facts = courseFacts(course.title, course.places), left = course.remainingSeconds.length
  const untimed = facts.untimed || course.remainingSeconds.some(seconds => seconds >= untimedSeconds)
  const limitMinutes = untimed ? null : course.remainingSeconds.reduce((sum, seconds) => sum + minutesOf(seconds), 0)
  const fresh = left === course.places && facts.minutes !== undefined
  const expected = left === 0 ? 0 : fresh ? facts.minutes! : limitMinutes
  const reasons = left === 0 ? ['FINISHED' as const] : expected === null ? ['UNTIMED_PARTWAY' as const] : expected > maxMinutes ? ['OVER_TIME' as const] : []
  return {
    courseId: course.id, maxMinutes, fits: expected === null ? null : expected <= maxMinutes, expectedMinutes: expected,
    basis: left === 0 ? 'finished' as const : fresh ? 'course' as const : 'limits_left' as const, left, limitMinutesLeft: limitMinutes, untimed, reasons,
    address: origin + coursePath(course.id), url: origin + coursePath(course.id),
  }
}

const refusalText: Record<PersonalRefusal['code'], string> = {
  UNKNOWN_PLACE: '공개 장소가 아닌 ID가 있습니다. find_places가 돌려준 장소 ID로 다시 보내세요.',
  UNVERIFIED_FEATURE: '현장 확인하지 않은 특징이 있습니다. find_places가 돌려준 특징 ID만 쓰거나 빼고 보내세요.',
  RULE_FAILED: '코스 규칙에 맞지 않습니다. blockers의 이유를 고친 계획으로 다시 보내세요.',
  DAILY_LIMIT: `개인 코스는 하루 ${personalLimits.daily}개까지 만듭니다. 내일 다시 만드세요.`, ACCOUNT_CLOSED: '닫은 계정입니다.',
}

/**
 * join_course and create_personal_course are listed for every token; calling them without quest:join or course:personal gets
 * 403 insufficient_scope before they run. The AI host's registered name is kept with a personal course.
 */
export function registerCourseTools(server: McpServer, origin: string, actor: TokenActor, measure: PersonalMeasure, paused = false) {
  const { accountId, client } = actor
  const home = origin + '/', record = origin + '/account'
  const unknownCourse = (id: string) => failed('UNKNOWN_COURSE', '그 ID의 코스가 없습니다. find_courses가 돌려준 courseId만 쓰세요.', { rejected: { courseId: id }, url: home })
  server.registerTool('find_courses', {
    title: '코스 찾기',
    description: '누구나 참가하는 코스와 참가한 코스를 이름·지역·시간·난이도·테마로 찾습니다(10개까지). name은 코스 이름의 일부입니다. 띄어쓰기는 무시하고, 여러 낱말이면 모두 든 코스를 찾습니다(예: "경안천" → 경안천 한 바퀴, 쌍령동 경안천 걷기). 사람이 코스 이름을 말하면 name으로 찾으세요. 장소 수·거리·예상 시간·난이도는 게임의 코스 카드와 같은 값입니다. 코스마다 url(코스 화면)과 mapUrl(3D 지도)이 있습니다. city(gwangju 광주시, seoul 서울시)를 주면 그 도시의 코스만 찾습니다.' + showLink,
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({
      name: z.string().trim().min(1).max(40).optional(), region: z.enum(regions).optional(), maxMinutes: z.number().int().min(10).max(600).optional(),
      level: z.enum(['쉬움', '보통', '어려움']).optional(), untimed: z.boolean().optional(), theme: z.enum(themes).optional(), city: cityOption,
    }),
    outputSchema: z.strictObject({ courses: z.array(z.strictObject(courseShape)).max(10), url: link }),
    annotations: read,
  }, async ({ name: search, region, maxMinutes, level, untimed, theme, city }) => {
    const found = (await mcpCourses(accountId, null, paused)).filter(course => inCity(city, course)).map(course => described(origin, course)).filter(course =>
      (!search || nameMatches(course.name, search)) && (!region || course.region === region) && (maxMinutes === undefined || (course.minutes !== null && course.minutes <= maxMinutes))
      && (!level || course.level === level) && (untimed === undefined || course.untimed === untimed)
      && (!theme || (course.themes[theme] ?? 0) > 0)).slice(0, 10)
    return answered({ courses: found, url: home }, found.length
      ? found.map(course => [course.name, course.places + '곳', course.distance, course.time, course.level, 'courseId ' + course.id, course.url].filter(Boolean).join(' · ')).join('\n')
      : (search ? `이름에 "${search}"가 든 코스가 없습니다. ` : '조건에 맞는 코스가 없습니다. ') + '게임에서 코스를 고르세요.')
  })

  server.registerTool('get_course', {
    title: '코스 읽기',
    description: '코스 하나의 장소 수·거리·예상 시간·난이도와 게임 주소를 읽습니다. 참가한 코스는 찾은 장소와 남은 수, 지금 받을 미션의 장소, 내 진행 화면(recordUrl)을 함께 읽습니다. find_courses가 돌려준 courseId만 쓰세요.' + showLink,
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ courseId }),
    outputSchema: z.strictObject({
      ...courseShape,
      next: z.union([z.strictObject({ open: z.literal(true) }),
        z.strictObject({ open: z.literal(false), place: z.string().max(120), limitMinutes: z.number().int().nullable(), retry: z.boolean() })]).nullable().optional(),
      recordUrl: link.optional(),
    }),
    annotations: read,
  }, async ({ courseId: id }) => {
    const course = await oneCourse(accountId, id, paused)
    if (!course) return unknownCourse(id)
    const value: Record<string, unknown> = described(origin, course)
    if (course.joined) {
      const next = await nextMission(accountId, course.id)
      value.next = !next ? null : next.open ? { open: true }
        : { open: false, place: clip(next.place, 120), limitMinutes: next.seconds >= untimedSeconds ? null : minutesOf(next.seconds), retry: next.retry }
      value.recordUrl = record
    }
    return answered(value, [value.name, value.mapUrl && '3D 지도: ' + value.mapUrl, value.recordUrl && '내 진행: ' + value.recordUrl].filter(Boolean).join('\n'))
  })

  server.registerTool('check_plan', {
    title: '시간 안에 끝나는지 계산',
    description: '코스를 정한 시간 안에 마칠 수 있는지 서버가 계산합니다. 아무것도 저장하지 않습니다. 답의 plan을 join_course에 넘기면 같은 계산이 그대로일 때만 참가합니다. find_courses가 돌려준 courseId만 쓰세요.' + showLink,
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ courseId, maxMinutes: z.number().int().min(1).max(1440) }),
    outputSchema: z.strictObject({
      courseId: uuid, maxMinutes: z.number().int(), fits: z.boolean().nullable(), expectedMinutes: z.number().int().nullable(),
      basis: z.enum(['finished', 'course', 'limits_left']), left: z.number().int(), limitMinutesLeft: z.number().int().nullable(), untimed: z.boolean(),
      reasons: z.array(z.enum(['FINISHED', 'UNTIMED_PARTWAY', 'OVER_TIME'])), address, url: link, plan: z.string().max(200), planExpiresAt: z.string().max(40),
    }),
    annotations: read,
  }, async ({ courseId: id, maxMinutes }) => {
    const course = await oneCourse(accountId, id, paused)
    if (!course) return unknownCourse(id)
    const plan = planFor(origin, course, maxMinutes)
    const value = { ...plan, ...planHandle(accountId, course.id, maxMinutes, planDigest(plan)) }
    const text = plan.expectedMinutes === null ? '제한 시간이 없는 코스라 남은 시간을 계산하지 않습니다.'
      : `예상 ${plan.expectedMinutes}분 · 요청 ${maxMinutes}분 · ${plan.fits ? '시간 안에 끝납니다.' : '시간을 넘습니다.'}`
    return answered(value, text)
  })

  // Paused: joining a public course is frozen (transport.ts); the code stays for LOCATIONQUEST_FULL_GAME=on.
  if (!paused) server.registerTool('join_course', {
    title: '코스 참가',
    description: '누구나 참가하는 코스에 참가합니다. 미션은 받지 않습니다. 답의 nextUrl(코스 화면)을 열고 장소 가까이에서 다음 미션을 받아 수락하세요. check_plan의 plan을 함께 보내면 그 계산이 지금도 같을 때만 참가합니다. find_courses가 돌려준 courseId만 쓰세요.' + showLink,
    _meta: secured('quest:read', 'quest:join'),
    inputSchema: z.strictObject({ courseId, plan: z.string().max(200).optional() }),
    outputSchema: z.strictObject({ courseId: uuid, joined: z.literal(true), already: z.boolean(), planChecked: z.boolean(), address, url: link, nextUrl: link, mapUrl: link.optional() }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ courseId: id, plan: handle }) => {
    const course = await oneCourse(accountId, id, paused)
    if (!course) return unknownCourse(id)
    if (handle !== undefined) {
      const checked = readPlanHandle(accountId, handle)
      const url = origin + coursePath(course.id)
      if (checked === 'PLAN_EXPIRED') return failed('PLAN_EXPIRED', 'plan이 끝났습니다. check_plan을 다시 부르세요.', { url })
      if (checked === 'PLAN_INVALID' || checked.courseId !== course.id) {
        return failed('PLAN_INVALID', '이 연결에서 이 코스로 받은 plan이 아닙니다. check_plan이 돌려준 plan을 그대로 보내세요.', { url })
      }
      const now = planFor(origin, course, checked.minutes)
      if (planDigest(now) !== checked.digest) {
        return failed('PLAN_CHANGED', '그 뒤로 코스나 진행이 바뀌었습니다. check_plan을 다시 부르세요.', { plan: now, url })
      }
    }
    const already = course.joined
    if (!already && !await joinOpenProgram(accountId, course.programId)) return unknownCourse(id)
    // The course screen offers the next mission under the course's name: the same address continues to it.
    const url = origin + coursePath(course.id)
    const value = { courseId: course.id, joined: true as const, already, planChecked: handle !== undefined, address: url, url, nextUrl: url, ...courseMap(origin, course) }
    return answered(value, (already ? '이미 참가한 코스입니다.' : '참가했습니다.') + ' 다음 미션 받기: ' + value.nextUrl + (value.mapUrl ? '\n3D 지도: ' + value.mapUrl : ''))
  })

  server.registerTool('find_places', {
    title: '장소 찾기',
    description: '개인 코스에 넣을 수 있는 공개 장소를 찾습니다. 지역 없이 부르면 공개 장소가 있는 지역 목록을, 지역을 주면 그 지역의 장소와 현장 확인한 특징, 장소의 3D 지도(mapUrl)를 돌려줍니다. city(gwangju 광주시, seoul 서울시)를 주면 그 도시의 지역과 장소만 돌려줍니다.' + showLink,
    _meta: secured('quest:read'),
    inputSchema: z.strictObject({ areaCode: z.string().regex(/^[a-z0-9-]{1,80}$/u).optional(), kind: z.string().min(1).max(40).optional(), city: cityOption }),
    outputSchema: z.strictObject({
      areas: z.array(z.strictObject({ areaCode: z.string().max(80), places: z.number().int(), kinds: z.array(z.string().max(40)) })).max(100).optional(),
      areaCode: z.string().max(80).optional(),
      places: z.array(z.strictObject({
        id: uuid, name, kind: z.string().max(40), latitude: z.number(), longitude: z.number(),
        features: z.array(z.strictObject({ id: uuid, kind: z.string().max(20), value: z.string().max(60) })), mapUrl: link.optional(),
      })).max(60).optional(),
      url: link,
    }),
    annotations: read,
  }, async ({ areaCode, kind, city }) => {
    if (!areaCode) {
      const areas = (await placeAreas()).filter(area => inCity(city, area))
        .map(({ areaCode: code, places, kinds }) => ({ areaCode: code, places, kinds: kinds.map(each => clip(each, 40)) }))
      return answered({ areas, url: home }, areas.map(area => `${area.areaCode} · ${area.places}곳`).join('\n'))
    }
    const places = (await placesIn(areaCode, kind ?? null)).filter(place => inCity(city, place)).map(place => {
      const path = gameMapAt(place, { name: place.name })
      return { ...place, name: clip(place.name, 120), kind: clip(place.kind, 40), ...(path && { mapUrl: origin + path }) }
    })
    return answered({ areaCode, places, url: home },
      places.length ? places.map(place => [`${place.name} (${place.kind})`, 'placeId ' + place.id,
        place.features.length ? 'featureId ' + place.features.map(feature => `${feature.value}=${feature.id}`).join(', ') : '', place.mapUrl].filter(Boolean).join(' · ')).join('\n')
        : '공개 장소가 없습니다.')
  })

  server.registerTool('create_personal_course', {
    title: '개인 코스 만들기',
    description: `고른 공개 장소와 순서로 본인만 보는 코스를 만듭니다. 장소 ${personalLimits.fewest}~${personalLimits.most}곳, 한 지역, 버스 정류장은 절반까지, `
      + `걷는 거리 ${personalLimits.shortest}~${personalLimits.longest}m. 거리와 제한 시간은 서버가 계산합니다. 공개 순위·동네 도장·겨루기에는 들어가지 않습니다. `
      + 'placeId에는 find_places가 준 장소 id(UUID)를 씁니다. 장소 이름을 보내면 같은 이름의 공개 장소가 하나일 때만 그 장소로 바꿉니다. 답의 url은 만든 코스 화면입니다.' + showLink,
    _meta: secured('quest:read', 'course:personal'),
    inputSchema: z.strictObject({
      stops: z.array(z.strictObject({ placeId: z.string().trim().min(1).max(120), featureId: uuid.optional() })).min(1).max(30),
      maxMinutes: z.number().int().min(15).max(240).optional(),
    }),
    outputSchema: z.strictObject({
      outcome: z.enum(['created', 'existing']), runId: uuid, address, url: link, recordUrl: link, name: name.optional(), places: z.number().int().optional(),
      meters: z.number().optional(), minutes: z.number().int().optional(), level: z.string().max(10).optional(),
      limitsMinutes: z.array(z.number().int()).max(30).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async input => {
    // An app that sent place names gets the public place of that name when exactly one carries it; otherwise it is told to look first.
    const names = input.stops.map(stop => stop.placeId).filter(value => !uuid.safeParse(value).success)
    const byName = names.length ? await publicPlaceIdsByName(names) : new Map<string, string>()
    const unknown = names.filter(name => !byName.has(name))
    if (unknown.length) {
      return failed('UNKNOWN_PLACE', 'find_places로 장소를 먼저 찾아 그 placeId(UUID)를 보내세요. 이름이 같은 공개 장소가 없거나 여럿입니다.',
        { rejected: { placeIds: unknown }, url: home })
    }
    const plan = { ...input, stops: input.stops.map(stop => ({ ...stop, placeId: byName.get(stop.placeId) ?? stop.placeId })) }
    try {
      const made = await createPersonalCourse(accountId, client, plan, measure)
      const url = origin + coursePath(made.runId)
      const value = { ...made, ...(made.outcome === 'created' && { name: clip(made.name, 120) }), address: url, url, recordUrl: record + '#my-courses' }
      return answered(value, (made.outcome === 'existing' ? '같은 요청으로 만든 코스입니다.' : '개인 코스를 만들었습니다.') + ' 내 코스 목록: ' + value.recordUrl)
    } catch (error) {
      if (!(error instanceof PersonalRefusal)) throw error
      return failed(error.code, refusalText[error.code], { ...error.details, url: record + '#my-courses' })
    }
  })
}
