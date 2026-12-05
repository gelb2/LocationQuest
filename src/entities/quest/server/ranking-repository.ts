import 'server-only'
import { readNamed } from '@/shared/server/postgres'
import { rowsFor } from '@/shared/server/visitor-query'

export type RankingEntry = { rank: number; name: string; done: number; me: boolean }

/** The first 20 participants and the reader. A course outside open programs is shown to its participants only. */
export async function questRanking(accountId: string | null, runId: string | null = null) {
  const [visible, rows] = await Promise.all([
    runId === null || rowsFor(accountId,
      `SELECT 1 FROM course_runs JOIN programs program USING (program_id)
       WHERE run_id = $1 AND (program.open_join OR EXISTS (
         SELECT 1 FROM program_participations joined WHERE joined.program_id = program.program_id AND joined.account_id = $2))`,
      [runId, accountId]).then(found => found.length === 1),
    rowsFor<RankingEntry>(accountId,
      `WITH finished AS (
         SELECT participant.account_id, count(*)::integer AS done, max(photo.accepted_at) AS reached_at
         FROM quest_issues issue
         JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
         JOIN program_participations participant USING (participation_id)
         JOIN accounts account ON account.account_id = participant.account_id AND account.closed_at IS NULL
         JOIN programs program ON program.program_id = participant.program_id
         WHERE issue.state = 'approved' AND CASE WHEN $1::uuid IS NULL THEN program.open_join
           ELSE program.program_id = (SELECT program_id FROM course_runs WHERE run_id = $1) AND issue.quest_identity_id IN (
             SELECT listed.quest_identity_id FROM course_slots slot JOIN quest_definitions listed USING (definition_id) WHERE slot.run_id = $1) END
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
  const { rows: [record] } = await readNamed<ParticipantRecord>(
    `WITH finished AS (
       SELECT issue.program_id, issue.quest_identity_id, (photo.accepted_at AT TIME ZONE 'Asia/Seoul')::date AS day,
              extract(epoch FROM photo.accepted_at - issue.started_at) AS seconds
       FROM program_participations participant
       JOIN quest_issues issue USING (participation_id)
       JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
       WHERE participant.account_id = $1 AND issue.state = 'approved'
     ), passed AS (
       SELECT issue.program_id, issue.quest_identity_id FROM program_participations participant JOIN quest_issues issue USING (participation_id)
       WHERE participant.account_id = $1 AND issue.state = 'skipped'
     ), days AS (
       SELECT day, count(*)::integer AS done, day - row_number() OVER (ORDER BY day)::integer AS streak FROM finished GROUP BY day
     ), streaks AS (
       SELECT count(*)::integer AS length, max(day) AS last_day FROM days GROUP BY streak
     )
     SELECT (SELECT count(*)::integer FROM finished) AS done,
       (SELECT count(DISTINCT missions)::integer FROM (
          SELECT array_agg(listed.quest_identity_id ORDER BY listed.quest_identity_id) AS missions,
                 count(finished.day) + least(count(passed.quest_identity_id), 1) AS done
          FROM (SELECT DISTINCT program_id FROM finished) joined JOIN course_runs run USING (program_id)
          JOIN course_slots slot USING (run_id) JOIN quest_definitions listed USING (definition_id)
          LEFT JOIN finished ON finished.program_id = run.program_id AND finished.quest_identity_id = listed.quest_identity_id
          LEFT JOIN passed ON passed.program_id = run.program_id AND passed.quest_identity_id = listed.quest_identity_id
          GROUP BY run.run_id) course WHERE done >= cardinality(missions)) AS courses,
       (SELECT round(avg(seconds))::integer FROM finished) AS "averageSeconds",
       coalesce((SELECT length FROM streaks WHERE last_day >= (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 1), 0) AS "currentStreak",
       coalesce((SELECT max(length) FROM streaks), 0) AS "bestStreak",
       coalesce((SELECT jsonb_agg(jsonb_build_object('date', day, 'done', done) ORDER BY day)
        FROM days WHERE day > (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date - 84), '[]') AS days`, [accountId],
  )
  return record
}
