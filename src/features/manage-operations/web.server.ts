// 정본: [운영 스위치](../../../OPERATOR-SECURITY-CANON.md#운영-스위치)
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { OperationsChange, OperationsSettings } from './contract'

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
