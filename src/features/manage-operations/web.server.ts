// 정본: [운영 스위치](../../../OPERATOR-SECURITY-CANON.md#운영-스위치)
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { FailedInspection, JobRun, OperationsChange, OperationsSettings } from './contract'

export { programReport, recordReportDownload, reportCsv, reportPeriod } from './server/report'

export async function readOperationsSettings() {
  const { rows: [row] } = await db().query<OperationsSettings>(
    `SELECT issuance_paused AS "issuancePaused", reports_paused AS "reportsPaused", auto_approve AS "autoApprove", revision,
       updated_at AS "updatedAt", (SELECT nickname FROM account_credentials WHERE account_id = updated_by) AS "updatedBy"
     FROM operations_settings`)
  return row
}

export async function operationsHistory() {
  const { rows } = await db().query<OperationsChange>(
    `SELECT revision, issuance_paused AS "issuancePaused", reports_paused AS "reportsPaused", auto_approve AS "autoApprove", reason,
       changed_at AS "changedAt", coalesce((SELECT nickname FROM account_credentials WHERE account_id = actor_id), actor_id::text) AS "actorName"
     FROM operations_settings_audit ORDER BY revision DESC LIMIT 20`)
  return rows
}

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_SETTINGS'],
  stale: [409, 'SETTINGS_CHANGED'],
}

export async function changeOperationsSettings(actor: string, input: Record<string, unknown>) {
  const { revision, issuancePaused, reportsPaused, autoApprove, reason } = input
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 || revision > 2_147_483_647 ||
    typeof issuancePaused !== 'boolean' || typeof reportsPaused !== 'boolean' || typeof autoApprove !== 'boolean' ||
    typeof reason !== 'string' || !reason.trim() || reason.length > 500) throw new HttpError(400, 'INVALID_SETTINGS')
  const { rows: [result] } = await db().query<{ outcome: string; current_revision: number | null }>(
    'SELECT * FROM change_operations_settings($1, $2, $3, $4, $5, $6)',
    [actor, revision, issuancePaused, reportsPaused, autoApprove, reason.trim()],
  )
  if (result.outcome === 'changed' || result.outcome === 'unchanged') return { outcome: result.outcome, revision: result.current_revision }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected settings outcome')
}

export async function jobRuns() {
  const { rows } = await db().query<JobRun>(
    `SELECT run_id AS id, status, started_at AS "startedAt", finished_at AS "finishedAt", processed, failed, counts,
       error_code AS "errorCode", deployment FROM job_runs WHERE job = 'evidence' ORDER BY started_at DESC LIMIT 50`)
  return rows
}

/** When the hourly photo job last ran to its end, failed photos or not. */
export async function lastCompletedRun() {
  const { rows: [row] } = await db().query<{ at: Date | null }>(
    `SELECT max(finished_at) AS at FROM job_runs WHERE job = 'evidence' AND status IN ('succeeded', 'partial')`)
  return row.at
}

/** Photos still waiting for a decision whose inspection used up its four tries. */
export async function failedInspections() {
  const { rows } = await db().query<FailedInspection>(
    `SELECT photo.submission_id AS id, photo.accepted_at AS "acceptedAt", version.name AS place, issue.published_copy AS mission
     FROM evidence_files file JOIN quest_submissions photo USING (submission_id) JOIN quest_issues issue USING (issue_id)
     JOIN quest_definitions definition USING (definition_id) JOIN place_versions version ON version.place_version_id = definition.place_version_id
     WHERE file.inspection_state = 'inspection_failed' AND photo.status = 'pending'
     ORDER BY photo.accepted_at, photo.submission_id LIMIT 50`)
  return rows
}

const retryErrors: Record<string, [number, string]> = {
  forbidden: [403, 'PHOTO_REVIEWER_REQUIRED'],
  invalid: [400, 'INVALID_REQUEST_KEY'],
  not_found: [404, 'NOT_FOUND'],
  state_changed: [409, 'INSPECTION_STATE_CHANGED'],
  idempotency_conflict: [409, 'IDEMPOTENCY_CONFLICT'],
}

/** Sends a photo whose inspection used up its tries back to the queue. */
export async function retryInspection(actor: string, submission: string, key: string) {
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT retry_evidence_inspection($1, $2, $3) AS outcome', [actor, submission, key])
  if (row.outcome === 'queued' || row.outcome === 'replay') return { outcome: row.outcome }
  const error = retryErrors[row.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected retry outcome')
}
