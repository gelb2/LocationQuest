import 'server-only'
import { db } from '@/shared/server/postgres'

export type RankingEntry = { rank: number; name: string; done: number; me: boolean }

/** The first 20 participants and the reader. A course outside open programs is shown to its participants only. */
export async function questRanking(accountId: string | null, runId: string | null = null) {
  const [visible, { rows }] = await Promise.all([
    runId === null || db().query(
      `SELECT 1 FROM course_runs JOIN programs program USING (program_id)
       WHERE run_id = $1 AND (program.open_join OR EXISTS (
         SELECT 1 FROM program_participations joined WHERE joined.program_id = program.program_id AND joined.account_id = $2))`,
      [runId, accountId]).then(result => result.rowCount === 1),
    db().query<RankingEntry>(
      `WITH finished AS (
         SELECT participant.account_id, count(*)::integer AS done, max(photo.accepted_at) AS reached_at
         FROM quest_issues issue
         JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
         JOIN program_participations participant USING (participation_id)
         JOIN programs program ON program.program_id = participant.program_id
         WHERE issue.state = 'approved' AND CASE WHEN $1::uuid IS NULL THEN program.open_join ELSE issue.run_id = $1 END
         GROUP BY participant.account_id
       ), ranked AS (
         SELECT account_id, done, rank() OVER (ORDER BY done DESC, reached_at)::integer AS rank FROM finished
       )
       SELECT rank, coalesce(credential.nickname, '참가자 ' || upper(left(md5(account_id::text), 4))) AS name, done,
              account_id IS NOT DISTINCT FROM $2::uuid AS me
       FROM ranked LEFT JOIN account_credentials credential USING (account_id)
       WHERE rank <= 20 OR account_id = $2 ORDER BY rank, name`, [runId, accountId]),
  ])
  return visible ? rows : undefined
}

export type ParticipantRecord = {
  done: number
  courses: number
  averageSeconds: number | null
  currentStreak: number
  bestStreak: number
  days: { date: string; done: number }[]
}

/** Days follow Korean time of the accepted photo, so a late review does not break a streak. */
export async function participantRecord(accountId: string) {
  const { rows: [record] } = await db().query<ParticipantRecord>(
    `WITH finished AS (
       SELECT issue.run_id, issue.definition_id, (photo.accepted_at AT TIME ZONE 'Asia/Seoul')::date AS day,
              extract(epoch FROM photo.accepted_at - issue.started_at) AS seconds
       FROM program_participations participant
       JOIN quest_issues issue USING (participation_id)
       JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
       WHERE participant.account_id = $1 AND issue.state = 'approved'
     ), days AS (
       SELECT day, count(*)::integer AS done, day - row_number() OVER (ORDER BY day)::integer AS streak FROM finished GROUP BY day
     ), streaks AS (
       SELECT count(*)::integer AS length, max(day) AS last_day FROM days GROUP BY streak
     )
     SELECT (SELECT count(*)::integer FROM finished) AS done,
       (SELECT count(*)::integer FROM (SELECT run_id, count(DISTINCT definition_id) AS done FROM finished GROUP BY run_id) course
        WHERE done = (SELECT count(*) FROM course_slots slot WHERE slot.run_id = course.run_id)) AS courses,
       (SELECT round(avg(seconds))::integer FROM finished) AS "averageSeconds",
       coalesce((SELECT length FROM streaks WHERE last_day >= (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 1), 0) AS "currentStreak",
       coalesce((SELECT max(length) FROM streaks), 0) AS "bestStreak",
       coalesce((SELECT jsonb_agg(jsonb_build_object('date', day, 'done', done) ORDER BY day)
        FROM days WHERE day > (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 84), '[]') AS days`, [accountId],
  )
  return record
}
