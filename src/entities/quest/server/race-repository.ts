import 'server-only'
import { db, readNamed } from '@/shared/server/postgres'

/** `finds` are the seconds from this runner's first accepted mission to each photo. Only the reader and the sender of the link have a `code`. */
export type Runner = { code: string; name: string; me: boolean; finds: number[] }

const most = 20

/**
 * This participant, everyone met through a race link, and the sender of the link being opened. The one ahead comes first.
 * Codes are made for that circle only; making one for every participant of the course took 0.4ms at 71 and grows with the course.
 * Every course screen sends it, so it is planned once per connection.
 */
export async function courseRace(accountId: string | null, runId: string, code: string | null) {
  const { rows } = await readNamed<Runner>(
    `WITH mine AS (
       SELECT participation_id FROM program_participations JOIN course_runs USING (program_id) JOIN accounts USING (account_id)
       WHERE run_id = $2 AND account_id = $1 AND closed_at IS NULL
     ), hosts AS (
       SELECT participation_id AS id FROM mine UNION SELECT host_id FROM race_friends JOIN mine ON guest_id = participation_id
     ), circle AS (
       SELECT id FROM hosts UNION SELECT guest_id FROM race_friends JOIN hosts ON host_id = id
       UNION SELECT participation_id FROM program_participations JOIN course_runs USING (program_id)
       WHERE run_id = $2 AND $3::text IS NOT NULL AND left(md5('race' || participation_id), 12) = $3
     ), entered AS (
       SELECT participation_id, account_id, left(md5('race' || participation_id), 12) AS code
       FROM circle JOIN program_participations ON participation_id = id JOIN course_runs USING (program_id) JOIN accounts USING (account_id)
       WHERE run_id = $2 AND closed_at IS NULL
     )
     SELECT code, coalesce(nickname, '참가자 ' || upper(left(md5(account_id::text), 4))) AS name, account_id IS NOT DISTINCT FROM $1::uuid AS me, finds
     FROM entered LEFT JOIN account_credentials USING (account_id) CROSS JOIN LATERAL (
       SELECT coalesce(array_agg(extract(epoch FROM found_at - began)::integer ORDER BY found_at) FILTER (WHERE found_at IS NOT NULL), '{}') AS finds
       FROM (SELECT photo.accepted_at AS found_at, min(least(issue.started_at, missed.started_at)) OVER () AS began
         FROM quest_issues issue LEFT JOIN quest_missed_attempts missed USING (issue_id)
         LEFT JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved' AND issue.state = 'approved'
         WHERE issue.participation_id = entered.participation_id AND issue.quest_identity_id IN (
           SELECT listed.quest_identity_id FROM course_slots slot JOIN quest_definitions listed USING (definition_id) WHERE slot.run_id = $2)) walked
     ) walk ORDER BY cardinality(finds) DESC, finds[cardinality(finds)], name`, [accountId, runId, code])
  // Someone else's code would open the races of their other friends.
  return rows.filter((runner, index) => index < most || runner.me)
    .map(runner => ({ ...runner, code: runner.me || runner.code === code ? runner.code : '' }))
}

/** Opening a friend's link after joining the course puts both into one race. */
export async function enterRace(accountId: string, runId: string, code: string) {
  await db().query(
    `INSERT INTO race_friends (host_id, guest_id)
     SELECT host.participation_id, guest.participation_id FROM course_runs run
     JOIN program_participations host USING (program_id) JOIN accounts ON accounts.account_id = host.account_id AND closed_at IS NULL
     JOIN program_participations guest USING (program_id)
     WHERE run.run_id = $2 AND guest.account_id = $1 AND host.account_id <> $1 AND left(md5('race' || host.participation_id), 12) = $3
     ON CONFLICT DO NOTHING`, [accountId, runId, code])
}
