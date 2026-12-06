// 정본: [회원 관리](../../../OPERATOR-SECURITY-CANON.md#회원-관리)
// Members are participant accounts: anonymous until they register a nickname. The operator site reads their play, never a password hash
// or a recovery code, and a super administrator suspends or lifts one with a reason in a function that records it.
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { MemberRow, MemberSort } from './contract'

export const memberPageSize = 50
const autoReviewer = '00000000-0000-4000-8000-000000000015'
const order: Record<MemberSort, string> = {
  joined: '"joinedAt" DESC', 'joined-old': '"joinedAt" ASC', active: '"lastActive" DESC', 'active-old': '"lastActive" ASC',
}

/** Members, never operator accounts, with their play counted from participations, missions and photos. */
const memberQuery = (where: string) => `
  WITH member AS (
    SELECT a.account_id, a.created_at, a.closed_at, a.suspended_at, c.nickname
    FROM accounts a LEFT JOIN account_credentials c USING (account_id)
    WHERE NOT EXISTS (SELECT 1 FROM operator_accounts o WHERE o.account_id = a.account_id) AND a.account_id <> '${autoReviewer}' AND ${where}
  ), play AS (
    SELECT p.account_id, count(DISTINCT i.run_id)::integer AS courses, (count(*) FILTER (WHERE i.state = 'approved'))::integer AS score,
      max(greatest(p.registered_at, i.started_at)) AS at
    FROM program_participations p LEFT JOIN quest_issues i USING (participation_id)
    WHERE p.account_id IN (SELECT account_id FROM member) GROUP BY p.account_id
  ), photo AS (
    SELECT p.account_id, max(s.accepted_at) AS at
    FROM program_participations p JOIN quest_issues i USING (participation_id) JOIN quest_submissions s USING (issue_id)
    WHERE p.account_id IN (SELECT account_id FROM member) GROUP BY p.account_id
  )
  SELECT m.account_id AS "accountId", m.nickname, m.created_at AS "joinedAt", greatest(m.created_at, play.at, photo.at) AS "lastActive",
    coalesce(play.courses, 0) AS courses, coalesce(play.score, 0) AS score,
    CASE WHEN m.closed_at IS NOT NULL THEN 'closed' WHEN m.suspended_at IS NOT NULL THEN 'suspended' ELSE 'active' END AS state,
    count(*) OVER ()::integer AS total
  FROM member m LEFT JOIN play USING (account_id) LEFT JOIN photo USING (account_id)`

/** A page of members, found by a part of the nickname or the start of the account ID, in the order asked for. */
export async function listMembers({ search, sort, page }: { search: string; sort: MemberSort; page: number }) {
  const like = '%' + search.replace(/[\\%_]/gu, letter => '\\' + letter) + '%'
  const { rows } = await db().query<MemberRow & { total: number }>(
    `${memberQuery(`($1 = '' OR c.nickname ILIKE $2 OR a.account_id::text LIKE $3)`)}
     ORDER BY ${order[sort]}, "accountId" LIMIT ${memberPageSize} OFFSET $4`,
    [search, like, search.toLowerCase() + '%', page * memberPageSize])
  return { rows, total: rows[0]?.total ?? (page > 0 ? await countMembers(search, like) : 0) }
}

async function countMembers(search: string, like: string) {
  const { rows: [row] } = await db().query<{ total: number }>(
    `SELECT count(*)::integer AS total FROM accounts a LEFT JOIN account_credentials c USING (account_id)
     WHERE NOT EXISTS (SELECT 1 FROM operator_accounts o WHERE o.account_id = a.account_id) AND a.account_id <> '${autoReviewer}'
       AND ($1 = '' OR c.nickname ILIKE $2 OR a.account_id::text LIKE $3)`, [search, like, search.toLowerCase() + '%'])
  return row.total
}

export type MemberCourse = { runId: string; title: string; missions: number; approved: number; open: number; lastStarted: string | null }
export type MemberPhoto = { submissionId: string; place: string; acceptedAt: string; status: string }
export type MemberSuspension = { suspended: boolean; reason: string; actorName: string | null; occurredAt: string }

/** One member with the courses played, the latest photos and the suspensions. */
export async function readMember(accountId: string) {
  const { rows: [member] } = await db().query<MemberRow>(`${memberQuery('a.account_id = $1')}`, [accountId])
  if (!member) throw new HttpError(404, 'NOT_FOUND')
  const [courses, photos, suspensions] = await Promise.all([
    db().query<MemberCourse>(
      `SELECT i.run_id AS "runId",
         coalesce((SELECT d.title FROM quest_course_drafts d WHERE d.published_run_id = i.run_id LIMIT 1), program.name, '코스 ' || left(i.run_id::text, 8)) AS title,
         count(*)::integer AS missions, (count(*) FILTER (WHERE i.state = 'approved'))::integer AS approved,
         (count(*) FILTER (WHERE i.state IN ('issued', 'in_review', 'needs_resubmission')))::integer AS open, max(i.started_at) AS "lastStarted"
       FROM program_participations p JOIN quest_issues i USING (participation_id) JOIN programs program ON program.program_id = p.program_id
       WHERE p.account_id = $1 GROUP BY i.run_id, program.name ORDER BY max(i.started_at) DESC NULLS LAST LIMIT 100`, [accountId]),
    db().query<MemberPhoto>(
      `SELECT s.submission_id AS "submissionId", coalesce(version.name, '장소') AS place, s.accepted_at AS "acceptedAt", s.status
       FROM program_participations p JOIN quest_issues i USING (participation_id) JOIN quest_submissions s USING (issue_id)
       LEFT JOIN quest_definitions definition ON definition.definition_id = i.definition_id
       LEFT JOIN places place ON place.place_id = definition.place_id
       LEFT JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       WHERE p.account_id = $1 ORDER BY s.accepted_at DESC LIMIT 50`, [accountId]),
    db().query<MemberSuspension>(
      `SELECT suspended, reason, account_name(actor_id) AS "actorName", occurred_at AS "occurredAt"
       FROM account_suspension_audit WHERE account_id = $1 ORDER BY audit_id DESC LIMIT 20`, [accountId]),
  ])
  return { member, courses: courses.rows, photos: photos.rows, suspensions: suspensions.rows }
}

const outcomes: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'], not_found: [404, 'NOT_FOUND'], operator: [409, 'OPERATOR_ACCOUNT'], invalid: [400, 'INVALID_SUSPENSION'],
}

/** Suspends or lifts a member with a reason; the database function checks the super administrator again and records it. */
export async function changeMemberSuspension(actorId: string, accountId: string, input: Record<string, unknown>) {
  const { suspended, reason } = input
  if (typeof suspended !== 'boolean' || typeof reason !== 'string' || !reason.trim() || reason.length > 300) {
    throw new HttpError(400, 'INVALID_SUSPENSION')
  }
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT change_account_suspension($1, $2, $3, $4) AS outcome',
    [actorId, accountId, suspended, reason.trim()])
  if (row.outcome === 'changed' || row.outcome === 'unchanged') return { outcome: row.outcome }
  const error = outcomes[row.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected suspension outcome')
}

/** New members today and in seven days (Korean days), members now and those who registered a nickname, for the dashboard. */
export async function memberFigures() {
  const { rows: [row] } = await db().query<{ today: number; week: number; total: number; named: number }>(
    `WITH midnight AS (SELECT date_trunc('day', statement_timestamp() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul' AS at)
     SELECT (count(*) FILTER (WHERE a.created_at >= midnight.at))::integer AS today,
       (count(*) FILTER (WHERE a.created_at >= midnight.at - interval '6 days'))::integer AS week,
       (count(*) FILTER (WHERE a.closed_at IS NULL))::integer AS total,
       (count(c.account_id) FILTER (WHERE a.closed_at IS NULL))::integer AS named
     FROM accounts a LEFT JOIN account_credentials c USING (account_id), midnight
     WHERE NOT EXISTS (SELECT 1 FROM operator_accounts o WHERE o.account_id = a.account_id) AND a.account_id <> '${autoReviewer}'`)
  return row
}
