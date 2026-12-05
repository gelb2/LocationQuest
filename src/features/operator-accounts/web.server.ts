// 정본: [운영자 역할](../../../OPERATOR-SECURITY-CANON.md#운영자-역할)
import 'server-only'
import { HttpError } from '@/shared/http/response'
import { isOperatorRole, operatorRoles } from '@/shared/operator-roles'
import { readOperatorRoles } from '@/shared/server/auth'
import { db } from '@/shared/server/postgres'
import { matchingStep, openOperatorSecret, sealOperatorSecret } from '@/shared/server/web-session/operator-code'
import { readSessionDigest } from '@/shared/server/web-session/store'
import type { OperatorAccount } from './contract'

export async function readOperatorAccount(actorId: string, accountId: string) {
  const { rows: [account] } = await db().query<OperatorAccount>(
    `SELECT target.account_id AS "accountId", target.operator_role_version AS version,
       ARRAY(SELECT role FROM account_roles WHERE account_id = target.account_id AND role = ANY($3::text[]) ORDER BY role) AS roles,
       coalesce((SELECT jsonb_agg(a.entry ORDER BY a.version DESC) FROM (
         SELECT role_version AS version, jsonb_build_object('version', role_version, 'actorId', actor_id, 'role', role,
           'granted', granted, 'reason', reason, 'occurredAt', occurred_at,
           'actorName', (SELECT nickname FROM account_credentials WHERE account_id = actor_id)) AS entry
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

/** Enrolls the authenticator on first use, then marks this session as verified. */
export async function verifyOperatorCode(accountId: string, input: Record<string, unknown>) {
  const { code, secret } = input
  if (typeof code !== 'string') throw new HttpError(400, 'INVALID_OPERATOR_CODE')
  if (!(await readOperatorRoles(accountId)).length) throw new HttpError(403, 'OPERATOR_ROLE_REQUIRED')
  if (typeof secret === 'string') {
    if (matchingStep(secret, code) === undefined) throw new HttpError(401, 'OPERATOR_CODE_FAILED')
    const { rows: [row] } = await db().query<{ saved: boolean }>(
      'SELECT enroll_operator_code($1, $2) AS saved', [accountId, sealOperatorSecret(accountId, secret)],
    )
    if (!row.saved) throw new HttpError(409, 'OPERATOR_ALREADY_ENROLLED')
  }
  const { rows: [row] } = await db().query<{ sealed: string | null }>('SELECT begin_operator_code($1) AS sealed', [accountId])
  const step = row.sealed ? matchingStep(openOperatorSecret(accountId, row.sealed), code) : undefined
  const session = await readSessionDigest()
  if (step === undefined || !session) throw new HttpError(401, 'OPERATOR_CODE_FAILED')
  const { rows: [result] } = await db().query<{ verified: boolean }>(
    'SELECT finish_operator_code($1, $2, $3) AS verified', [accountId, session, step],
  )
  if (!result.verified) throw new HttpError(401, 'OPERATOR_CODE_FAILED')
}
