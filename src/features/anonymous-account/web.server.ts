// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정)
import 'server-only'
import { createHash, randomInt } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { decoyHash, hashPassword, passwordMatches } from '@/shared/server/password'
import { db } from '@/shared/server/postgres'
import { rowsFor } from '@/shared/server/visitor-query'
import { establishWebSession } from '@/shared/server/web-session/store'

const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function recoveryCode() {
  return Array.from({ length: 20 }, () => letters[randomInt(32)]).join('').replace(/(.{5})(?=.)/gu, '$1-')
}

function recoveryDigest(code: string) {
  const plain = code.toUpperCase().replace(/[\s-]/gu, '').replace(/O/gu, '0').replace(/[IL]/gu, '1')
  return createHash('sha256').update(plain).digest()
}

function nicknameInput(value: unknown) {
  const name = typeof value === 'string' ? value.normalize('NFKC').trim() : ''
  if (!/^[\p{L}\p{N}_-]{2,20}$/u.test(name)) throw new HttpError(400, 'INVALID_NICKNAME')
  return name
}

/** The bucket that counts sign-in and recovery attempts at one nickname, matched the way the database matches it (`lower`). */
export function nicknameBucket(value: unknown) {
  return typeof value === 'string' && value.length <= 100 ? 'nickname:' + value.normalize('NFKC').trim().toLowerCase() : ''
}

function passwordInput(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 100) throw new HttpError(400, 'INVALID_PASSWORD')
  return value
}

/**
 * Logging in only compares with the stored hash, so it takes any name and password a stored one can be: new nicknames follow
 * `nicknameInput` and new passwords `passwordInput`, but the demo participants (scripts/demo-data.mjs) have a space in the name and
 * a password the owner set with `demo-data.mjs password`.
 */
function loginNickname(value: unknown) {
  const name = typeof value === 'string' ? value.normalize('NFKC').trim() : ''
  if (name.length < 2 || name.length > 20 || /\p{Cc}/u.test(name)) throw new HttpError(400, 'INVALID_NICKNAME')
  return name
}

function loginPassword(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 100) throw new HttpError(400, 'INVALID_PASSWORD')
  return value
}

export async function startAnonymously() {
  const { rows: [row] } = await db().query<{ id: string }>('SELECT create_anonymous_account() AS id')
  if (!await establishWebSession('anonymous', row.id)) throw new Error('Anonymous session was not created')
  return row.id
}

export async function registerNickname(accountId: string, input: Record<string, unknown>) {
  const nickname = nicknameInput(input.nickname)
  const password = await hashPassword(passwordInput(input.password))
  const code = recoveryCode()
  const { rows: [row] } = await db().query<{ outcome: string }>(
    'SELECT register_nickname($1, $2, $3, $4) AS outcome', [accountId, nickname, password, recoveryDigest(code)],
  )
  if (row.outcome === 'taken') throw new HttpError(409, 'NICKNAME_TAKEN')
  if (row.outcome === 'registered') throw new HttpError(409, 'ALREADY_REGISTERED')
  if (row.outcome !== 'saved') throw new HttpError(404, 'NOT_FOUND')
  return { recoveryCode: code }
}

/**
 * Sign-up with a nickname and a password typed twice (사용자 지시 2026-12-07: 닉네임 / 암호 / 암호재입력 -> 무조건 가입). A participant who
 * already played without signing up keeps that record under the new nickname. Without one, the account and its nickname are made together,
 * so a nickname already in use leaves nothing behind. [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정)
 */
export async function signUp(accountId: string | undefined, input: Record<string, unknown>) {
  const nickname = nicknameInput(input.nickname)
  const plain = passwordInput(input.password)
  if (input.passwordAgain !== plain) throw new HttpError(400, 'PASSWORD_MISMATCH')
  if (accountId) return registerNickname(accountId, input)
  const password = await hashPassword(plain), code = recoveryCode()
  const client = await db().connect()
  let created: string | undefined
  try {
    await client.query('BEGIN')
    const { rows: [account] } = await client.query<{ id: string }>('SELECT create_anonymous_account() AS id')
    const { rows: [row] } = await client.query<{ outcome: string }>('SELECT register_nickname($1, $2, $3, $4) AS outcome',
      [account.id, nickname, password, recoveryDigest(code)])
    if (row.outcome === 'saved') created = account.id
    await client.query(created ? 'COMMIT' : 'ROLLBACK')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
  if (!created) throw new HttpError(409, 'NICKNAME_TAKEN')
  if (!await establishWebSession('anonymous', created)) throw new Error('Session was not created')
  return { recoveryCode: code }
}

export async function logIn(input: Record<string, unknown>) {
  const nickname = loginNickname(input.nickname)
  const password = loginPassword(input.password)
  const { rows: [row] } = await db().query<{ account_id: string; password_hash: string }>(
    'SELECT * FROM begin_nickname_login($1)', [nickname],
  )
  const matched = await passwordMatches(password, row?.password_hash ?? await decoyHash)
  if (!row || !matched) throw new HttpError(401, 'LOGIN_FAILED')
  await db().query('SELECT finish_nickname_login($1, $2)', [row.account_id, row.password_hash])
  // A suspended member (058) is told so after the right password, instead of a session the site then ignores.
  const { rows: [account] } = await db().query<{ suspended: boolean }>(
    'SELECT suspended_at IS NOT NULL AS suspended FROM accounts WHERE account_id = $1', [row.account_id])
  if (account?.suspended) throw new HttpError(403, 'ACCOUNT_SUSPENDED')
  await establishWebSession('anonymous', row.account_id)
}

export async function recover(input: Record<string, unknown>) {
  const nickname = nicknameInput(input.nickname)
  const password = passwordInput(input.password)
  if (typeof input.recoveryCode !== 'string' || input.recoveryCode.length > 60) throw new HttpError(401, 'RECOVERY_FAILED')
  const next = recoveryCode()
  const { rows: [row] } = await db().query<{ id: string | null }>(
    'SELECT recover_nickname($1, $2, $3, $4) AS id',
    [nickname, recoveryDigest(input.recoveryCode), await hashPassword(password), recoveryDigest(next)],
  )
  if (!row.id) throw new HttpError(401, 'RECOVERY_FAILED')
  await establishWebSession('anonymous', row.id)
  return { recoveryCode: next }
}

export async function joinProgram(accountId: string, programId: string) {
  const { rows: [row] } = await db().query<{ joined: boolean }>('SELECT join_open_program($1, $2) AS joined', [accountId, programId])
  if (!row.joined) throw new HttpError(404, 'NOT_FOUND')
}

type OpenCourse = { id: string; programId: string; title: string | null; places: number }

/**
 * Open courses not yet joined. Visitors share one list read once in half an hour; a participant reads their own, so a course registered by
 * the operator command shows at once. `runId` is the course someone followed a link to. It may be newer than the visitors' list.
 * [공개 코스 자료](../../../INFRASTRUCTURE-MIGRATION-CANON.md#공개-코스-자료)
 */
export async function openCourses(accountId: string | null, runId?: string) {
  const sql = `SELECT course.run_id AS id, program.program_id AS "programId", coalesce(draft.title, program.name) AS title,
       (SELECT count(*)::integer FROM course_slots slot WHERE slot.run_id = course.run_id) AS places
     FROM programs program JOIN course_runs course USING (program_id)
     LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
     WHERE program.open_join AND course.paused_at IS NULL AND NOT EXISTS (
       SELECT 1 FROM program_participations joined WHERE joined.program_id = program.program_id AND joined.account_id = $1)
     ORDER BY course.course_version DESC, course.run_id LIMIT 50`
  const listed = await rowsFor<OpenCourse>(accountId, sql, [accountId])
  return accountId || !runId || listed.some(course => course.id === runId) ? listed : (await db().query<OpenCourse>(sql, [null])).rows
}
