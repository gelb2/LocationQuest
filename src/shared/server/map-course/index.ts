// 정본: [지도 코스 조절](../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절). 저장 함수는 db/migrations/073_map_course_sights.sql.
// 게임모드와 일반모드의 세 관리 기능이 함께 쓰는 저장과 공개. 칸의 뜻은 모르고 이름(argos, tours, sights)만 안다.
import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { courseCheckHeader, courseOwnerHeader } from '@/shared/course-editor'
import { errorResponse, HttpError } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '../auth'
import { evidenceStore } from '../evidence-store.mjs'
import { db } from '../postgres'

export type MapCourse = 'argos' | 'tours' | 'sights'
export interface CourseVersion { revision: number; content: unknown; createdAt: string; actorName: string | null }

/** 저장 요청 본문의 상한. DB의 한 판본 상한(argos 24,000, tours·sights 200,000바이트)에 JSON의 기호를 더한 크기다. */
export const courseBodyLimit = 32 * 1024
export const courseBodyLimits: Record<MapCourse, number> = { argos: courseBodyLimit, tours: 256 * 1024, sights: 256 * 1024 }
const fileOf = (course: MapCourse) => `map-course/${course}.json`

/** 세션이 끝나도 같은 계정인지 대조할 값. 로그인과 역할은 요청마다 따로 확인한다. */
export function courseEditorOwner(course: MapCourse, accountId: string) {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  if (!key) throw new HttpError(503, 'COURSE_EDITOR_UNAVAILABLE')
  return createHmac('sha256', key).update(`course-editor:${course}:${accountId}`).digest('base64url')
}

/** 화면과 API는 최고관리자만 쓴다. 쓰기는 같은 출처의 요청만 받는다. */
export async function courseAdmin(request: Request, course: MapCourse, write: boolean) {
  if (write) requireWriteOrigin(request)
  const actor = await requireOperatorActor()
  const owner = request.headers.get(courseOwnerHeader)
  if (owner !== null || request.headers.get(courseCheckHeader) === '1') {
    if (!owner || !/^[A-Za-z0-9_-]{43}$/u.test(owner)) throw new HttpError(400, 'COURSE_EDITOR_OWNER_REQUIRED')
    const expected = courseEditorOwner(course, actor.accountId)
    if (!timingSafeEqual(Buffer.from(owner), Buffer.from(expected))) throw new HttpError(403, 'COURSE_EDITOR_OWNER_CHANGED')
  }
  if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
  return actor.accountId
}

/** 호출자가 권한과 계정을 확인한 뒤, 내용을 읽지 않고 현재 판본 번호만 준다. */
export async function courseEditorRevision(course: MapCourse) {
  const { rows: [row] } = await db().query<{ revision: number }>(
    'SELECT coalesce(max(revision), 0) AS revision FROM map_course_versions WHERE course = $1', [course])
  return { revision: row.revision }
}

/** 새 판본부터 스무 개. */
export async function courseVersions(course: MapCourse): Promise<CourseVersion[]> {
  const { rows } = await db().query<{ revision: number; content: unknown; createdAt: Date; actorName: string | null }>(
    `SELECT revision, content, created_at AS "createdAt", account_name(actor) AS "actorName" FROM map_course_versions
     WHERE course = $1 ORDER BY revision DESC LIMIT 20`, [course])
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }))
}

/** 새 판본부터 스무 개의 번호와 때, 담당자. 판본이 큰 목록은 내용을 빼고 읽고, 고른 판본만 `courseContent`로 받는다. */
export async function courseHistory(course: MapCourse): Promise<Omit<CourseVersion, 'content'>[]> {
  const { rows } = await db().query<{ revision: number; createdAt: Date; actorName: string | null }>(
    `SELECT revision, created_at AS "createdAt", account_name(actor) AS "actorName" FROM map_course_versions
     WHERE course = $1 ORDER BY revision DESC LIMIT 20`, [course])
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }))
}

/** 한 판본의 내용. 번호를 주지 않으면 지금 값이고, 저장한 적이 없거나 없는 번호면 비운다. */
export async function courseContent(course: MapCourse, revision?: number): Promise<{ revision: number; content: unknown } | undefined> {
  const { rows } = await db().query<{ revision: number; content: unknown }>(
    `SELECT revision, content FROM map_course_versions WHERE course = $1 AND ($2::integer IS NULL OR revision = $2)
     ORDER BY revision DESC LIMIT 1`, [course, revision ?? null])
  return rows[0]
}

type Kept = { at: number; bytes: Buffer; tag: string }
// 관리 API와 공개 API가 다른 묶음으로 빌드돼도 같은 자리를 쓴다.
const shared = globalThis as typeof globalThis & { lqMapCourse?: Partial<Record<MapCourse, Kept>> }

function store() {
  const found = evidenceStore()
  if (!found) throw new HttpError(503, 'STORE_UNAVAILABLE')
  return found
}

/** 판본을 남기고 게임이 읽는 파일을 바꾼다. 파일에 판본과 다른 내용을 실으려면 `published`로 준다. 파일을 바꾸지 못하면 판본도 남기지 않는다. */
export async function saveCourse(actor: string, course: MapCourse, base: unknown, content: object, published = content) {
  if (typeof base !== 'number' || !Number.isSafeInteger(base) || base < 0 || base > 2_147_483_646) throw new HttpError(400, 'INVALID_VERSION')
  const files = store(), client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [row] } = await client.query<{ outcome: string; saved_revision: number }>('SELECT * FROM save_map_course($1, $2, $3, $4::jsonb)',
      [actor, course, base, JSON.stringify(content)])
    if (row.outcome === 'forbidden') throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    if (row.outcome === 'conflict') throw new HttpError(409, 'COURSE_CHANGED')
    if (row.outcome === 'invalid') throw new HttpError(400, 'INVALID_COURSE')
    if (row.outcome !== 'saved') throw new Error('Unexpected course outcome')
    await files.replace(fileOf(course), Buffer.from(JSON.stringify({ v: 1, revision: row.saved_revision, content: published })), 'application/json')
    await client.query('COMMIT')
    delete shared.lqMapCourse?.[course]
    return { revision: row.saved_revision }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally { client.release() }
}

const nothing = Buffer.from('{"v":1,"revision":0,"content":{}}')

/** 게임이 받는 파일. 로그인과 DB 조회가 없고, 저장소도 1분에 한 번만 읽는다. */
export async function publicCourse(request: Request, course: MapCourse) {
  try {
    const now = Date.now(), all = shared.lqMapCourse ??= {}
    let kept = all[course]
    if (!kept || now - kept.at >= 60_000) {
      const bytes = await store().read(fileOf(course)) ?? nothing
      kept = all[course] = { at: now, bytes, tag: '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '"' }
    }
    const headers = { 'Cache-Control': 'public, max-age=60', 'Vercel-CDN-Cache-Control': 'public, max-age=60', ETag: kept.tag, 'X-Content-Type-Options': 'nosniff' }
    // 앞단이 압축하면 태그에 W/를 붙인다.
    if (request.headers.get('if-none-match')?.replace(/^W\//u, '') === kept.tag) return new Response(null, { status: 304, headers })
    return new Response(new Uint8Array(kept.bytes), { headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })
  } catch (error) {
    return errorResponse(error)
  }
}
