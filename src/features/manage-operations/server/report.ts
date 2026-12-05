// 정본: [프로그램 운영 보고서](../../../../OPERATOR-SECURITY-CANON.md#프로그램-운영-보고서)
import 'server-only'
import { HttpError, requireUuid } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { failureKinds, type FailureKind } from '@/shared/failures'
import { reportColumns, type ProgramReport, type ReportPeriod, type ReportRow } from '../contract'

const day = /^\d{4}-\d{2}-\d{2}$/u
const kstDate = (time: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(time)

/** The program and the Korean dates asked for, or the last 30 days. A period runs from 00:00 of the first day to 24:00 of the last. */
export function reportPeriod(input: { program?: string | null; from?: string | null; to?: string | null }): ReportPeriod {
  const to = input.to || kstDate(Date.now()), from = input.from || kstDate(Date.parse(to + 'T00:00:00+09:00') - 29 * 86_400_000)
  if (!day.test(from) || !day.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || from > to ||
    Date.parse(to) - Date.parse(from) > 366 * 86_400_000) throw new HttpError(400, 'INVALID_REPORT_PERIOD')
  return { programId: requireUuid(input.program ?? ''), from, to }
}

const bounds = `WITH bounds AS (SELECT ($2::date)::timestamp AT TIME ZONE 'Asia/Seoul' AS start_at,
  ($3::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul' AS end_at)`

// Missions received in the period, with their state now. A mission taken again after running out of time counts once as timed out.
const cohort = `${bounds}, cohort AS (
  SELECT issue.issue_id, issue.run_id, issue.participation_id, issue.quest_identity_id, issue.started_at, definition.place_id,
    issue.state = 'expired' OR missed.issue_id IS NOT NULL
      OR (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < statement_timestamp()) AS timed_out,
    issue.state, (SELECT count(*) FROM quest_submissions photo WHERE photo.issue_id = issue.issue_id) AS photos
  FROM quest_issues issue CROSS JOIN bounds JOIN quest_definitions definition USING (definition_id)
  LEFT JOIN quest_missed_attempts missed ON missed.issue_id = issue.issue_id
  WHERE issue.program_id = $1 AND issue.started_at >= bounds.start_at AND issue.started_at < bounds.end_at)`

const counts = `count(*)::int AS issued, coalesce(sum(photos), 0)::int AS photos,
  count(*) FILTER (WHERE state = 'approved')::int AS approved, count(*) FILTER (WHERE state = 'failed')::int AS failed,
  count(*) FILTER (WHERE state = 'needs_resubmission' AND NOT timed_out)::int AS resubmit,
  count(*) FILTER (WHERE state = 'in_review')::int AS reviewing, count(*) FILTER (WHERE timed_out AND state NOT IN ('approved', 'failed', 'in_review'))::int AS expired,
  count(*) FILTER (WHERE state = 'skipped')::int AS skipped, count(*) FILTER (WHERE state = 'issued' AND NOT timed_out)::int AS open`

export async function programReport({ programId, from, to }: ReportPeriod): Promise<ProgramReport> {
  const args = [programId, from, to]
  const { rows: [program] } = await db().query<{ id: string; name: string; registered: number }>(
    `SELECT program_id AS id, coalesce(name, '이름 없는 프로그램') AS name,
       (SELECT count(*)::int FROM program_participations WHERE program_id = $1) AS registered FROM programs WHERE program_id = $1`, [programId])
  if (!program) throw new HttpError(404, 'NOT_FOUND')
  const [total, courses, places, photos, failures] = await Promise.all([
    db().query<ReportRow & { active: number }>(`${cohort} SELECT ${counts}, count(DISTINCT participation_id)::int AS active FROM cohort`, args),
    db().query<ReportRow & { places: number; started: number; completed: number }>(`${cohort},
      slots AS (SELECT slot.run_id, listed.quest_identity_id FROM course_slots slot JOIN quest_definitions listed USING (definition_id)
        JOIN course_runs course USING (run_id) WHERE course.program_id = $1),
      walked AS (
        SELECT slots.run_id, issue.participation_id, min(issue.started_at) AS first_at,
          count(DISTINCT slots.quest_identity_id) FILTER (WHERE issue.state = 'approved') AS approved,
          count(DISTINCT slots.quest_identity_id) FILTER (WHERE issue.state = 'skipped') AS skipped
        FROM slots JOIN quest_issues issue ON issue.quest_identity_id = slots.quest_identity_id AND issue.run_id = slots.run_id
        GROUP BY slots.run_id, issue.participation_id)
      SELECT coalesce(draft.title, program.name, '이름 없는 코스') || ' · 판본 ' || course.course_version AS name,
        (SELECT count(*)::int FROM slots WHERE slots.run_id = course.run_id) AS places,
        (SELECT count(*)::int FROM walked CROSS JOIN bounds WHERE walked.run_id = course.run_id AND first_at >= start_at AND first_at < end_at) AS started,
        (SELECT count(*)::int FROM walked CROSS JOIN bounds WHERE walked.run_id = course.run_id AND first_at >= start_at AND first_at < end_at
           AND approved + least(skipped, 1) >= (SELECT count(*) FROM slots WHERE slots.run_id = course.run_id)) AS completed,
        stats.*
      FROM course_runs course JOIN programs program USING (program_id)
      LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
      CROSS JOIN LATERAL (SELECT ${counts} FROM cohort WHERE cohort.run_id = course.run_id) stats
      WHERE course.program_id = $1 AND stats.issued > 0 ORDER BY name LIMIT 100`, args),
    db().query<ReportRow>(`${cohort} SELECT version.name, ${counts} FROM cohort JOIN places place USING (place_id)
      JOIN place_versions version ON version.place_version_id = place.current_public_version_id
      GROUP BY place.place_id, version.name ORDER BY issued DESC, version.name LIMIT 300`, args),
    db().query<ProgramReport['photos']>(`${bounds},
      decided AS (
        SELECT review.decision, review.reviewer_id = '00000000-0000-4000-8000-000000000015' AS automatic,
          extract(epoch FROM review.reviewed_at - photo.accepted_at) AS waited,
          row_number() OVER (PARTITION BY review.submission_id ORDER BY review.state_version) AS turn
        FROM quest_reviews review JOIN quest_submissions photo USING (issue_id, submission_id) JOIN quest_issues issue USING (issue_id) CROSS JOIN bounds
        WHERE issue.program_id = $1 AND review.request_key <> 'removed' AND review.reviewed_at >= start_at AND review.reviewed_at < end_at)
      SELECT (SELECT count(*)::int FROM quest_submissions photo JOIN quest_issues issue USING (issue_id) CROSS JOIN bounds
          WHERE issue.program_id = $1 AND photo.accepted_at >= start_at AND photo.accepted_at < end_at) AS submitted,
        (SELECT count(*)::int FROM decided WHERE automatic) AS automatic,
        (SELECT count(*)::int FROM decided WHERE NOT automatic AND decision = 'approved') AS approved,
        (SELECT count(*)::int FROM decided WHERE NOT automatic AND decision = 'needs_resubmission') AS resubmit,
        (SELECT count(*)::int FROM decided WHERE NOT automatic AND decision = 'failed') AS failed,
        (SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY waited))::int FROM decided WHERE NOT automatic AND turn = 1) AS "waitSeconds",
        (SELECT count(*)::int FROM quest_issues WHERE program_id = $1 AND state = 'in_review') AS waiting`, args),
    db().query<{ kind: string; times: number }>(
      `SELECT kind, sum(times)::int AS times FROM screen_failures WHERE day BETWEEN $1::date AND $2::date GROUP BY kind ORDER BY times DESC, kind LIMIT 5`,
      [from, to]),
  ])
  const { active, ...totals } = total.rows[0]
  return { program: { id: program.id, name: program.name }, from, to, registered: program.registered, active, totals,
    courses: courses.rows, places: places.rows, photos: photos.rows[0], failures: failures.rows }
}

/** A cell a spreadsheet will not run: text that starts like a formula gets a leading apostrophe. */
export function csvCell(value: string | number | null) {
  const text = value === null ? '' : String(value)
  const safe = /^[=+\-@\t\r]/u.test(text) ? "'" + text : text
  return /[",\r\n]/u.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe
}

/** The report as CSV: UTF-8 with a byte order mark and CRLF, every cell safe from spreadsheet formulas. */
export function reportCsv(report: ProgramReport, madeAt: Date) {
  const kst = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })
  const counts = (row: Omit<ReportRow, 'name'>) => reportColumns.map(([key]) => row[key])
  const lines: (string | number | null)[][] = [
    ['LocationQuest 프로그램 운영 보고서'], ['프로그램', report.program.name], ['기간(한국 시간)', report.from, report.to], ['만든 시각', kst.format(madeAt)],
    ['등록한 참가자', report.registered], ['기간에 미션을 받은 참가자', report.active], [],
    ['구분', '이름', '장소', '코스 시작', '완주', ...reportColumns.map(([, name]) => name)],
    ['전체', report.program.name, null, null, null, ...counts(report.totals)],
    ...report.courses.map(row => ['코스', row.name, row.places, row.started, row.completed, ...counts(row)]),
    ...report.places.map(row => ['장소', row.name, null, null, null, ...counts(row)]), [],
    ['사진 접수', '자동 승인', '운영자 승인', '재촬영 요청', '실패 판정', '첫 판정까지 중앙값(초)', '지금 심사 대기'],
    [report.photos.submitted, report.photos.automatic, report.photos.approved, report.photos.resubmit, report.photos.failed, report.photos.waitSeconds, report.photos.waiting], [],
    ['화면 오류(전체 참가자)', '횟수'], ...report.failures.map(failure => [failureKinds[failure.kind as FailureKind] ?? failure.kind, failure.times]),
  ]
  return '﻿' + lines.map(line => line.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

/** A CSV download goes into the operator access record with the program and period, like a page opened. */
export async function recordReportDownload(accountId: string, request: Request, report: ProgramReport) {
  const network = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''
  await db().query('INSERT INTO operator_access (account_id, page, network) VALUES ($1, $2, $3)',
    [accountId, `/api/admin/reports/program.csv?programId=${report.program.id}&from=${report.from}&to=${report.to}`.slice(0, 200), network.slice(0, 64)])
}
