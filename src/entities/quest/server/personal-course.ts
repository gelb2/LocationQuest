import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { cityAt } from '@/shared/city'
import { db } from '@/shared/server/postgres'
import { courseLevel } from '../course-facts'
import { checkMissionSpec, DraftBlocked } from './course/mission-spec'
import { publishCourse } from './course/repository.mjs'

// A personal course an AI host plans for one participant. [개인 코스](../../../../USER-LLM-CANON.md#개인-코스)
// The server keeps only the AI's choice of places and their order: it measures the walk on the city grid, works out each mission's
// time limit as course registration does, applies the course rules and the mission validator, and stores what passes.

type Point = { latitude: number; longitude: number }
/** The walk grid and the registration's time limits, handed in by the route: they belong to the source pipeline. */
export interface PersonalMeasure { ready(): Promise<void>; walkMeters(a: Point, b: Point): number; missionSeconds(points: Point[]): number[] }
export interface PersonalPlan { stops: { placeId: string; featureId?: string }[]; maxMinutes?: number }
export interface PersonalBlocker { code: string; reason: string; stop?: number; [value: string]: unknown }

export const personalLimits = { fewest: 3, most: 12, shortest: 300, longest: 6000, stopShare: 0.5, daily: 3 } as const
const stopKind = '버스정류장'

export class PersonalRefusal extends Error {
  constructor(readonly code: 'UNKNOWN_PLACE' | 'UNVERIFIED_FEATURE' | 'RULE_FAILED' | 'DAILY_LIMIT' | 'ACCOUNT_CLOSED', readonly details: Record<string, unknown> = {}) {
    super(code)
  }
}

type Place = { placeId: string; versionId: string; entranceId: string; name: string; kind: string; areaCode: string; latitude: number; longitude: number }

/** Public places among the IDs with their first checked entrance, as the course composer takes them. */
async function publicPlaces(ids: string[]) {
  const { rows } = await db().query<Place>(
    `SELECT place.place_id AS "placeId", version.place_version_id AS "versionId", entrance.entrance_id AS "entranceId", version.name,
       version.kind, version.area_code AS "areaCode", entrance.latitude, entrance.longitude
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     JOIN LATERAL (SELECT entrance_id, latitude, longitude FROM place_entrance_versions
       WHERE place_version_id = version.place_version_id AND verified_at <= statement_timestamp() ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
     WHERE place.status = 'active' AND place.place_id = ANY ($1::uuid[])`, [ids])
  return new Map(rows.map(row => [row.placeId, row]))
}

/** The plan as the server reads it: a stable digest of the places, features and budget, for answering a repeat with the same course. */
export function planDigest(accountId: string, plan: PersonalPlan) {
  return createHash('sha256').update(JSON.stringify([accountId, plan.stops.map(stop => [stop.placeId.toLowerCase(), stop.featureId?.toLowerCase() ?? null]),
    plan.maxMinutes ?? null])).digest()
}

/**
 * Checks the plan without writing. Unknown places or features refuse at once; every broken course rule is listed. Returns the stops
 * with the walk to each and the course's minutes as the composer counts them: 63 m a minute and 2 minutes a place, in fives.
 */
async function reviewPlan(plan: PersonalPlan, measure: PersonalMeasure) {
  const ids = plan.stops.map(stop => stop.placeId.toLowerCase())
  const places = await publicPlaces([...new Set(ids)])
  const unknown = [...new Set(ids.filter(id => !places.has(id)))]
  if (unknown.length) throw new PersonalRefusal('UNKNOWN_PLACE', { rejected: { placeIds: unknown } })
  const features = plan.stops.flatMap((stop, index) => stop.featureId ? [{ id: stop.featureId.toLowerCase(), place: ids[index] }] : [])
  if (features.length) {
    const { rows } = await db().query<{ id: string; place: string }>(
      `SELECT feature_id::text AS id, place_id::text AS place FROM place_features WHERE feature_id = ANY ($1::uuid[]) AND status = 'field_check'`,
      [features.map(feature => feature.id)])
    const confirmed = new Set(rows.map(row => row.id + ':' + row.place))
    const missing = features.filter(feature => !confirmed.has(feature.id + ':' + feature.place)).map(feature => feature.id)
    if (missing.length) throw new PersonalRefusal('UNVERIFIED_FEATURE', { rejected: { featureIds: missing } })
  }
  const stops = ids.map(id => places.get(id)!)
  const blockers: PersonalBlocker[] = []
  const { fewest, most, shortest, longest, stopShare } = personalLimits
  if (stops.length < fewest) blockers.push({ code: 'TOO_FEW_PLACES', reason: `장소는 ${fewest}곳 이상이어야 합니다.`, places: stops.length })
  if (stops.length > most) blockers.push({ code: 'TOO_MANY_PLACES', reason: `장소는 ${most}곳까지입니다.`, places: stops.length })
  ids.forEach((id, index) => { if (ids.indexOf(id) !== index) blockers.push({ code: 'SAME_PLACE', reason: '같은 장소를 두 번 넣었습니다.', stop: index + 1 }) })
  const areas = [...new Set(stops.map(stop => stop.areaCode))]
  if (areas.length > 1) blockers.push({ code: 'AREAS_DIFFER', reason: '한 지역의 장소로만 만듭니다.', areas })
  // An area is a city's, but nothing in the place tables says which: the entrances do. Walks are not measured between cities.
  const cities = [...new Set(stops.map(stop => cityAt(stop)))]
  if (cities.length > 1) blockers.push({ code: 'CITIES_DIFFER', reason: '한 도시의 장소로만 만듭니다.', cities })
  const busStops = stops.filter(stop => stop.kind === stopKind).length
  if (busStops > stopShare * stops.length) blockers.push({ code: 'TOO_MANY_STOPS', reason: '버스 정류장은 장소의 절반까지입니다.', stops: busStops, places: stops.length })
  await measure.ready()
  const legs = stops.map((stop, index) => index ? Math.round(measure.walkMeters(stops[index - 1], stop) / 10) * 10 : 0)
  const meters = legs.reduce((sum, leg) => sum + leg, 0)
  if (stops.length >= 2 && meters < shortest) blockers.push({ code: 'WALK_TOO_SHORT', reason: `걷는 거리가 ${shortest}m보다 짧습니다.`, meters })
  if (meters > longest) blockers.push({ code: 'WALK_TOO_LONG', reason: `걷는 거리가 ${longest}m를 넘습니다.`, meters })
  const minutes = Math.max(5, Math.ceil((meters / 63 + 2 * stops.length) / 5) * 5)
  if (plan.maxMinutes !== undefined && minutes > plan.maxMinutes) {
    blockers.push({ code: 'OVER_TIME', reason: '정한 시간 안에 끝나지 않습니다.', minutes, maxMinutes: plan.maxMinutes })
  }
  return { stops, legs, meters, minutes, blockers }
}

/** The course's name: never one of the registered courses' titles, so no neighbourhood stamp or course note matches it. */
const nameOf = (stops: Place[]) => ('내 코스 · ' + stops[0].name + (stops.length > 1 ? ` 외 ${stops.length - 1}곳` : '')).slice(0, 120)

/**
 * Creates the course in one transaction: the private program, its only participant and the published run. A repeat of the same
 * plan returns the course made for it. Nothing is written when a rule, the validator or the daily limit refuses.
 */
export async function createPersonalCourse(accountId: string, clientName: string, plan: PersonalPlan, measure: PersonalMeasure) {
  const reviewed = await reviewPlan(plan, measure)
  if (reviewed.blockers.length) throw new PersonalRefusal('RULE_FAILED', { blockers: reviewed.blockers })
  const { stops, meters, minutes } = reviewed
  const seconds = measure.missionSeconds(stops)
  const programId = randomUUID(), runId = randomUUID(), name = nameOf(stops)
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [started] } = await client.query<{ outcome: string; run_id: string | null }>(
      'SELECT outcome, run_id FROM begin_personal_course($1, $2, $3, $4, $5, $6, $7)',
      [accountId, clientName.slice(0, 120), planDigest(accountId, plan), programId, runId, name, personalLimits.daily])
    if (started.outcome !== 'new') {
      await client.query(started.outcome === 'existing' ? 'COMMIT' : 'ROLLBACK')
      if (started.outcome === 'limit') throw new PersonalRefusal('DAILY_LIMIT', { daily: personalLimits.daily })
      if (started.outcome === 'closed') throw new PersonalRefusal('ACCOUNT_CLOSED')
      return { outcome: 'existing' as const, runId: started.run_id! }
    }
    await client.query('SELECT lock_course_program($1)', [programId])
    const missions = stops.map((stop, index) => ({ kind: 'entrance-sign' as const, placeId: stop.placeId, placeVersionId: stop.versionId,
      entranceId: stop.entranceId, durationSeconds: seconds[index] }))
    let checked
    try {
      checked = await checkMissionSpec(client, { id: runId, programId, areaCode: stops[0].areaCode, revision: 0, missions })
    } catch (error) {
      if (!(error instanceof DraftBlocked)) throw error
      await client.query('ROLLBACK')
      throw new PersonalRefusal('RULE_FAILED', { blockers: error.blockers.map(blocker => ({ code: 'MISSION_CHECK', reason: blocker.reason,
        ...(blocker.mission && { stop: blocker.mission }) })) })
    }
    await publishCourse(client, checked.course, checked.missions, checked.preview.digest)
    await client.query('COMMIT')
    return { outcome: 'created' as const, runId, name, places: stops.length, meters, minutes, level: courseLevel(minutes),
      limitsMinutes: seconds.map(value => Math.ceil(value / 60)) }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

/** The participant's personal courses, newest first, for My records. */
export async function personalCourses(accountId: string) {
  const { rows } = await db().query<{ runId: string; name: string; places: number; client: string; createdAt: string; paused: boolean }>(
    `SELECT personal.run_id AS "runId", program.name, personal.origin_client AS client, personal.created_at AS "createdAt",
       run.paused_at IS NOT NULL AS paused,
       (SELECT count(*)::integer FROM course_slots slot WHERE slot.run_id = personal.run_id) AS places
     FROM personal_courses personal JOIN programs program USING (program_id) JOIN course_runs run ON run.run_id = personal.run_id
     WHERE personal.account_id = $1 ORDER BY personal.created_at DESC LIMIT 50`, [accountId])
  return rows
}
