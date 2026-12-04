import 'server-only'
import { HttpError } from '@/shared/http/response'
import { isOperatorRole, operatorRoles } from '@/shared/operator-roles'
import { db } from '@/shared/server/postgres'
import type { OperatorAccount } from './contract'

export async function readOperatorAccount(actorId: string, accountId: string) {
  const { rows: [account] } = await db().query<OperatorAccount>(
    `SELECT target.account_id AS "accountId", target.operator_role_version AS version,
       ARRAY(SELECT role FROM account_roles WHERE account_id = target.account_id AND role = ANY($3::text[]) ORDER BY role) AS roles,
       coalesce((SELECT jsonb_agg(a.entry ORDER BY a.version DESC) FROM (
         SELECT role_version AS version, jsonb_build_object('version', role_version, 'actorId', actor_id, 'role', role,
           'granted', granted, 'reason', reason, 'occurredAt', occurred_at) AS entry
         FROM operator_role_audit WHERE account_id = target.account_id ORDER BY role_version DESC LIMIT 25
       ) a), '[]'::jsonb) AS audit
     FROM accounts target WHERE target.account_id = $2 AND EXISTS (
       SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'super_admin'
     )`, [actorId, accountId, operatorRoles],
  )
  if (!account) throw new HttpError(404, 'NOT_FOUND')
  return account
}

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'ROLE_VERSION_CHANGED'],
  last_super_admin: [409, 'LAST_SUPER_ADMIN'],
  invalid: [400, 'INVALID_ROLE_CHANGE'],
}

export async function changeOperatorRole(actorId: string, accountId: string, input: Record<string, unknown>) {
  const { role, granted, version, reason } = input
  if (!isOperatorRole(role) || typeof granted !== 'boolean' || typeof version !== 'number' ||
    !Number.isSafeInteger(version) || version < 1 || version > 2_147_483_647 ||
    typeof reason !== 'string' || !reason.trim() || reason.length > 300) {
    throw new HttpError(400, 'INVALID_ROLE_CHANGE')
  }
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT change_operator_role($1, $2, $3, $4, $5, $6) AS outcome',
    [actorId, accountId, role, granted, version, reason.trim()],
  )
  if (result.outcome === 'changed' || result.outcome === 'unchanged') return { outcome: result.outcome }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected role change outcome')
}
