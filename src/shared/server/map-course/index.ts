// 정본: [지도 코스 조절](../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절). 저장 함수는 db/migrations/070_map_course.sql.
// 게임모드와 일반모드의 두 관리 기능이 함께 쓰는 저장과 공개. 칸의 뜻은 모르고 이름(argos, tours)만 안다.
import 'server-only'
import { createHash } from 'node:crypto'
import { errorResponse, HttpError } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '../auth'
import { evidenceStore } from '../evidence-store.mjs'
import { db } from '../postgres'

export type MapCourse = 'argos' | 'tours'
export interface CourseVersion { revision: number; content: unknown; createdAt: string; actorName: string | null }

/** 저장 요청 본문의 상한. DB의 한 판본 상한(24KB)에 JSON의 기호를 더한 크기다. */
export const courseBodyLimit = 32 * 1024
const fileOf = (course: MapCourse) => `map-course/${course}.json`

/** 화면과 API는 최고관리자만 쓴다. 쓰기는 같은 출처의 요청만 받는다. */
export async function courseAdmin(request: Request, write: boolean) {
  if (write) requireWriteOrigin(request)
  const actor = await requireOperatorActor()
  if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
  return actor.accountId
}

/** 새 판본부터 스무 개. */
export async function courseVersions(course: MapCourse): Promise<CourseVersion[]> {
  const { rows } = await db().query<{ revision: number; content: unknown; createdAt: Date; actorName: string | null }>(
    `SELECT revision, content, created_at AS "createdAt", account_name(actor) AS "actorName" FROM map_course_versions
     WHERE course = $1 ORDER BY revision DESC LIMIT 20`, [course])
  return rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() }))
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
