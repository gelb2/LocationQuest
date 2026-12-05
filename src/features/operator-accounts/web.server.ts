// 정본: [운영자 역할](../../../OPERATOR-SECURITY-CANON.md#운영자-역할) · [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
import 'server-only'
import { createHash, createHmac, randomInt } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { isOperatorRole, operatorRoles } from '@/shared/operator-roles'
import { readOperatorRoles } from '@/shared/server/auth'
import { recordOperatorAuthFailure } from '@/shared/server/operator-auth-failures'
import { db } from '@/shared/server/postgres'
import { matchingStep, openOperatorSecret, sealOperatorSecret } from '@/shared/server/web-session/operator-code'
import { readSessionDigest } from '@/shared/server/web-session/store'
import type { OperatorAccount } from './contract'

const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** 75 random bits shown once; the database keeps only the SHA-256. */
function enrollmentCode() {
  return Array.from({ length: 15 }, () => letters[randomInt(32)]).join('').replace(/(.{5})(?=.)/gu, '$1-')
}

function enrollmentDigest(code: string) {
  const plain = code.toUpperCase().replace(/[\s-]/gu, '').replace(/O/gu, '0').replace(/[IL]/gu, '1')
  return createHash('sha256').update(plain).digest()
}

export async function readOperatorAccount(actorId: string, accountId: string) {
  const { rows: [account] } = await db().query<OperatorAccount>(
    `SELECT target.account_id AS "accountId", target.operator_role_version AS version,
       ARRAY(SELECT role FROM account_roles WHERE account_id = target.account_id AND role = ANY($3::text[]) ORDER BY role) AS roles,
       coalesce((SELECT jsonb_agg(a.entry ORDER BY a.version DESC) FROM (
         SELECT role_version AS version, jsonb_build_object('version', role_version, 'actorId', actor_id, 'role', role,
           'granted', granted, 'reason', reason, 'occurredAt', occurred_at,
           'actorName', (SELECT nickname FROM account_credentials WHERE account_id = actor_id)) AS entry
         FROM operator_role_audit WHERE account_id = target.account_id ORDER BY role_version DESC LIMIT 25
       ) a), '[]'::jsonb) AS audit,
       credential.nickname, coalesce(credential.operator_ready, false) AS enrolled,
       CASE WHEN credential.enroll_expires_at > clock_timestamp() THEN credential.enroll_expires_at END AS "codeExpiresAt",
       coalesce((SELECT jsonb_agg(e.entry ORDER BY e.audit_id DESC) FROM (
         SELECT audit_id, jsonb_build_object('id', audit_id, 'actorId', actor_id, 'removed', removed, 'reason', reason,
           'occurredAt', occurred_at, 'actorName', (SELECT nickname FROM account_credentials WHERE account_id = actor_id)) AS entry
         FROM operator_enrollment_audit WHERE account_id = target.account_id ORDER BY audit_id DESC LIMIT 10
       ) e), '[]'::jsonb) AS enrollments
     FROM accounts target LEFT JOIN account_credentials credential USING (account_id)
     WHERE target.account_id = $2 AND EXISTS (
       SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'super_admin'
     )`, [actorId, accountId, operatorRoles],
  )
  if (!account) throw new HttpError(404, 'NOT_FOUND')
  return account
}

/** The signed-in account's own enrollment state for the operator code form. */
export async function readOwnEnrollment(accountId: string) {
  const { rows: [row] } = await db().query<{ nickname: string; enrolled: boolean; codeReady: boolean }>(
    `SELECT nickname, operator_ready AS enrolled, coalesce(enroll_expires_at > clock_timestamp(), false) AS "codeReady"
     FROM account_credentials WHERE account_id = $1`, [accountId],
  )
  return row
}

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'ROLE_VERSION_CHANGED'],
  last_super_admin: [409, 'LAST_SUPER_ADMIN'],
  self: [409, 'OWN_AUTHENTICATOR'],
  no_nickname: [409, 'NO_NICKNAME'],
  invalid: [400, 'INVALID_ROLE_CHANGE'],
}

function versionAndReason({ version, reason }: Record<string, unknown>) {
  return typeof version === 'number' && Number.isSafeInteger(version) && version >= 1 && version <= 2_147_483_647 &&
    typeof reason === 'string' && reason.trim() !== '' && reason.length <= 300
}

/** A role given to a nickname account that has no authenticator yet comes with a one-time enrollment code. */
export async function changeOperatorRole(actorId: string, accountId: string, input: Record<string, unknown>) {
  const { role, granted, version, reason } = input
  if (!isOperatorRole(role) || typeof granted !== 'boolean' || !versionAndReason(input)) {
    throw new HttpError(400, 'INVALID_ROLE_CHANGE')
  }
  const code = enrollmentCode()
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT change_operator_role($1, $2, $3, $4, $5, $6, $7) AS outcome',
    [actorId, accountId, role, granted, version, (reason as string).trim(), granted ? enrollmentDigest(code) : null],
  )
  if (result.outcome === 'issued') return { outcome: 'changed', enrollmentCode: code }
  if (result.outcome === 'changed' || result.outcome === 'unchanged') return { outcome: result.outcome }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected role change outcome')
}

/** Removes another operator's authenticator, or replaces an unused code, and returns the new enrollment code once. */
export async function issueOperatorEnrollment(actorId: string, accountId: string, input: Record<string, unknown>) {
  if (!versionAndReason(input)) throw new HttpError(400, 'INVALID_ENROLLMENT')
  const code = enrollmentCode()
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT issue_operator_enrollment($1, $2, $3, $4, $5) AS outcome',
    [actorId, accountId, input.version, (input.reason as string).trim(), enrollmentDigest(code)],
  )
  if (result.outcome === 'reset' || result.outcome === 'issued') return { outcome: result.outcome, enrollmentCode: code }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected enrollment outcome')
}

async function refuse(accountId: string, kind: 'code' | 'enrollment' | 'limited', code = 'OPERATOR_CODE_FAILED'): Promise<never> {
  await recordOperatorAuthFailure(accountId, kind)
  throw new HttpError(401, code)
}

/**
 * Enrolls the authenticator with the enrollment code a super administrator issued, then marks this session as verified.
 * Every try counts toward the five in five minutes before any code is compared, and each failure is recorded.
 */
export async function verifyOperatorCode(accountId: string, input: Record<string, unknown>) {
  const { code, secret, enrollmentCode: given } = input
  if (typeof code !== 'string') throw new HttpError(400, 'INVALID_OPERATOR_CODE')
  if (!(await readOperatorRoles(accountId)).length) throw new HttpError(403, 'OPERATOR_ROLE_REQUIRED')
  const { rows: [counted] } = await db().query<{ sealed: string | null }>('SELECT sealed FROM begin_operator_attempt($1)', [accountId])
  if (!counted) return refuse(accountId, 'limited')
  let sealed = counted.sealed
  if (typeof secret === 'string') {
    if (matchingStep(secret, code) === undefined) return refuse(accountId, 'code')
    sealed = sealOperatorSecret(accountId, secret)
    const digest = typeof given === 'string' && given.length <= 40 ? enrollmentDigest(given) : null
    const { rows: [row] } = await db().query<{ outcome: string }>(
      'SELECT enroll_operator_code($1, $2, $3) AS outcome', [accountId, sealed, digest],
    )
    if (row.outcome === 'enrolled') throw new HttpError(409, 'OPERATOR_ALREADY_ENROLLED')
    if (row.outcome !== 'saved') return refuse(accountId, 'enrollment', 'ENROLLMENT_CODE_FAILED')
  }
  const step = sealed ? matchingStep(openOperatorSecret(accountId, sealed), code) : undefined
  const session = await readSessionDigest()
  if (!session) throw new HttpError(401, 'OPERATOR_CODE_FAILED')
  if (step === undefined) return refuse(accountId, 'code')
  const { rows: [result] } = await db().query<{ verified: boolean }>(
    'SELECT finish_operator_code($1, $2, $3) AS verified', [accountId, session, step],
  )
  if (!result.verified) return refuse(accountId, 'code')
}

/** A name for this sign-in under which a tab keeps input that failed to save. A new sign-in gets a new name. */
export async function inputOwner(accountId: string) {
  const session = await readSessionDigest()
  return createHmac('sha256', process.env.LOCATIONQUEST_OFFER_KEY ?? 'local').update(`kept-input:${accountId}:${session?.toString('hex') ?? 'local'}`)
    .digest('base64url').slice(0, 16)
}
