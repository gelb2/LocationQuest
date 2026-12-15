import 'server-only'
import { cache } from 'react'
import { db, readNamed } from '@/shared/server/postgres'
import { rowsFor } from '@/shared/server/visitor-query'
import type { QuestState } from './contract'
import type { Spot } from './distance'
export { walkedCourses } from './server/participant-repository'

export type Step = { issueId: string; place: string; spot: Spot; state: QuestState; seconds: number | null; photoId: string | null }

/**
 * What every participant of a course sees the same: its name, size, program and whether anyone may join. Read once for everyone and
 * read again after an operator changes a course, a program or a place. The link preview, the journey and the ranking of one page ask
 * for it, and Next.js does not share `unstable_cache` reads within a request, so React keeps one. [공개 코스 자료](../../../INFRASTRUCTURE-MIGRATION-CANON.md#공개-코스-자료)
 */
export const publicCourse = cache(async (runId: string) => {
  const [course] = await rowsFor<{ programId: string; title: string | null; places: number; open: boolean }>(null,
    `SELECT course.program_id AS "programId", coalesce(draft.title, program.name) AS title, program.open_join AS open,
       (SELECT count(*)::integer FROM course_slots slot WHERE slot.run_id = course.run_id) AS places
     FROM course_runs course JOIN programs program USING (program_id) LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
     WHERE course.run_id = $1`, [runId])
  return course
})

/**
 * One course as this participant has walked it, in the order the missions were accepted. Undefined when the participant has not joined it.
 * `personal` names the AI app when the course is this participant's own. Whether the course is paused is read with the steps, so a pause
 * made by the operator command shows at once. [개인 코스](../../../USER-LLM-CANON.md#개인-코스)
 */
export async function courseJourney(accountId: string, runId: string) {
  const [course, { rows: [walked] }] = await Promise.all([publicCourse(runId), readNamed<{ paused: boolean; client: string | null; steps: Step[] }>(
    `SELECT (SELECT paused_at IS NOT NULL FROM course_runs WHERE run_id = $2) AS paused,
       (SELECT personal.origin_client FROM personal_courses personal WHERE personal.run_id = $2 AND personal.account_id = $1) AS client,
       coalesce((SELECT json_agg(json_build_object('issueId', issue.issue_id, 'place', place.name, 'spot', jsonb_build_object('latitude', entry.latitude, 'longitude', entry.longitude),
           'state', CASE WHEN issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < statement_timestamp() THEN 'expired' ELSE issue.state END,
           'seconds', extract(epoch FROM receipt.accepted_at - issue.started_at)::integer, 'photoId', file.file_id) ORDER BY issue.started_at, issue.issue_id)
         FROM quest_issues issue
         JOIN quest_definitions definition USING (definition_id)
         JOIN place_versions place USING (place_version_id)
         JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
         LEFT JOIN LATERAL (SELECT submission_id, accepted_at FROM quest_submissions WHERE issue_id = issue.issue_id
           ORDER BY attempt_no DESC LIMIT 1) receipt ON TRUE
         LEFT JOIN evidence_files file ON file.submission_id = receipt.submission_id AND file.inspection_state = 'ready'
         WHERE issue.participation_id = participant.participation_id AND issue.program_id = participant.program_id
           AND (issue.run_id = $2 OR issue.quest_identity_id IN (
             SELECT listed.quest_identity_id FROM course_slots slot JOIN quest_definitions listed USING (definition_id) WHERE slot.run_id = $2))), '[]') AS steps
     FROM program_participations participant
     WHERE participant.account_id = $1 AND participant.program_id = (SELECT program_id FROM course_runs WHERE run_id = $2)`, [accountId, runId])])
  if (!course || !walked) return undefined
  const { steps } = walked
  return { title: course.title, places: course.places, paused: walked.paused, steps, personal: walked.client === null ? undefined : { client: walked.client },
    found: steps.filter(step => step.state === 'approved'), skipped: steps.filter(step => step.state === 'skipped').length }
}

export type FoundPlace = { issueId: string; place: string; spot: Spot; photoId: string | null }

/** Every place found so far with the approved photo, newest first. */
export async function album(accountId: string) {
  const { rows } = await db().query<FoundPlace>(
    `SELECT issue.issue_id AS "issueId", place.name AS place, jsonb_build_object('latitude', entry.latitude, 'longitude', entry.longitude) AS spot, file.file_id AS "photoId"
     FROM program_participations participant
     JOIN quest_issues issue USING (participation_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
     LEFT JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
     LEFT JOIN evidence_files file ON file.submission_id = photo.submission_id AND file.inspection_state = 'ready'
     WHERE participant.account_id = $1 AND issue.state = 'approved'
     ORDER BY issue.started_at DESC LIMIT 120`, [accountId])
  return rows
}

/** True while the automatic check is still running. After that a photo still in review waits for an operator. */
export async function checkingPhoto(issueId: string) {
  const { rows: [row] } = await db().query<{ checking: boolean }>(
    `SELECT file.inspection_state = 'queued' AS checking FROM quest_submissions photo JOIN evidence_files file USING (submission_id)
     WHERE photo.issue_id = $1 ORDER BY photo.attempt_no DESC LIMIT 1`, [issueId])
  return row?.checking ?? false
}

/** The place behind a mission, for reporting that it has changed. */
export async function missionPlace(issueId: string) {
  const { rows: [row] } = await db().query<{ id: string }>(
    'SELECT definition.place_id AS id FROM quest_issues issue JOIN quest_definitions definition USING (definition_id) WHERE issue.issue_id = $1', [issueId])
  return row?.id
}

/** For the link preview. Courses outside open programs stay unnamed. */
export async function sharedCourse(runId: string) {
  const course = await publicCourse(runId)
  return course?.open && course.title !== null ? { title: course.title, places: course.places } : undefined
}

/** The open edition that replaced this one, so old links and bookmarks still lead to the course. */
export async function currentEdition(runId: string) {
  const [row] = await rowsFor<{ id: string }>(null,
    `SELECT newer.run_id AS id FROM course_runs old JOIN course_runs newer ON newer.program_id = old.program_id AND newer.course_version > old.course_version
     WHERE old.run_id = $1 AND old.paused_at IS NOT NULL AND newer.paused_at IS NULL AND EXISTS (
       SELECT 1 FROM course_slots a JOIN quest_definitions x ON x.definition_id = a.definition_id
       JOIN quest_definitions y ON y.quest_identity_id = x.quest_identity_id JOIN course_slots b ON b.definition_id = y.definition_id
       WHERE a.run_id = old.run_id AND b.run_id = newer.run_id)
     ORDER BY newer.course_version DESC LIMIT 1`, [runId])
  return row?.id
}

/** The photo point behind an offer, so the participant can see how far it is before the clock starts. The same for everyone who is offered it. */
export async function offeredSpot(action: string, place: string) {
  const [spot] = await rowsFor<Spot>(null,
    `SELECT entry.latitude, entry.longitude
     FROM place_versions version
     JOIN places ON places.current_public_version_id = version.place_version_id
     JOIN quest_definitions definition ON definition.place_version_id = version.place_version_id
     JOIN quest_copy_variants copy USING (copy_id)
     JOIN place_entrance_versions entry ON entry.place_version_id = version.place_version_id AND entry.entrance_id = definition.entrance_id
     WHERE version.name = $2 AND copy.body = $1 LIMIT 1`, [action, place])
  return spot
}

/** Photo points of a course this participant has not found yet, without their names. */
export async function remainingSpots(accountId: string | null, runId: string) {
  return rowsFor<Spot>(accountId,
    `SELECT entry.latitude, entry.longitude FROM course_slots slot JOIN quest_definitions definition USING (definition_id)
     JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
     WHERE slot.run_id = $2 AND NOT EXISTS (
       SELECT 1 FROM quest_issues issue JOIN program_participations participant USING (participation_id)
       WHERE participant.account_id = $1 AND issue.quest_identity_id = definition.quest_identity_id AND issue.state = 'approved')`, [accountId, runId])
}

export async function foundCount(accountId: string) {
  const { rows: [row] } = await db().query<{ count: number }>(
    `SELECT count(*)::integer AS count FROM program_participations participant JOIN quest_issues issue USING (participation_id)
     WHERE participant.account_id = $1 AND issue.state = 'approved'`, [accountId])
  return row.count
}
