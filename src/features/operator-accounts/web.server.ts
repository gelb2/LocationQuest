// 정본: [운영자 역할](../../../OPERATOR-SECURITY-CANON.md#운영자-역할) · [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// Operator accounts live apart from participant accounts: their own table, their own sign-in at /admin/login and their own session.
import 'server-only'
import { createHmac } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { isOperatorRole, operatorRoles } from '@/shared/operator-roles'
import { readOperatorRoles } from '@/shared/server/auth'
import { recordOperatorAuthFailure } from '@/shared/server/operator-auth-failures'
import { decoyHash, hashPassword, passwordMatches } from '@/shared/server/password'
import { db } from '@/shared/server/postgres'
import { limitRequests } from '@/shared/server/request-limit'
import { noteLimited } from '@/shared/server/visits'
import { knownOperatorBrowser, rememberOperatorBrowser } from '@/shared/server/web-session/operator-browser'
import { matchingStep, openOperatorSecret, sealOperatorSecret } from '@/shared/server/web-session/operator-code'
import { openOperatorSession, operatorSessionDigest } from '@/shared/server/web-session/operator-store'
import type { OperatorAccount, OperatorAccountRow } from './contract'

const usernameRule = /^[a-z][a-z0-9_.-]{2,31}$/u

/** Lower case, 3 to 32 characters: letters, digits, `.`, `_`, `-`, starting with a letter. */
function username(value: unknown) {
  return typeof value === 'string' && value.length <= 100 ? value.normalize('NFKC').trim().toLowerCase() : ''
}

/**
 * Counts a try before anything is compared. A browser that has signed in to this username before has a count of its own. Every other
 * browser shares the username's: 4 in five minutes, so that two of those windows never fill the 10 the database allows and a known
 * browser always has tries left, and 20 in an hour. The first refusal of a window is recorded for an account that exists.
 */
async function countTry(name: string, known: string | undefined) {
  if (!name) return
  try {
    if (known) return await limitRequests('password_name', 'operator-browser:' + known)
    await limitRequests('operator_new', 'operator:' + name)
    await limitRequests('password_name', 'operator:' + name)
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 429) throw error
    const { retryAfter, first } = error as HttpError & { retryAfter: number; first: boolean }
    if (first) {
      const { rows: [row] } = await db().query<{ account_id: string }>('SELECT account_id FROM operator_accounts WHERE username = $1', [name])
      if (row) await recordOperatorAuthFailure(row.account_id, 'limited')
    }
    throw retryAfter === 300 ? Object.assign(new HttpError(429, 'LOGIN_LIMITED'), { retryAfter }) : error
  }
}

function passwordInput(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 100) throw new HttpError(400, 'INVALID_PASSWORD')
  return value
}

/**
 * Username and password open the operator session (2026-12-06: no authenticator step). Tries are counted before the password is
 * compared (`countTry`, and ten in five minutes for one username in the database); a missing username compares against a decoy so it takes as long. An account made without a
 * password (`admin` before its first sign-in) takes the password typed here as its own, stored as a hash and recorded; an account moved
 * by 055 never does. Returns whether the password was set now.
 */
export async function operatorLogIn(input: Record<string, unknown>) {
  const name = username(input.username)
  const password = typeof input.password === 'string' && input.password.length <= 100 ? input.password : ''
  const known = await knownOperatorBrowser(name)
  await countTry(name, known)
  const { rows: [row] } = usernameRule.test(name)
    ? await db().query<{ account_id: string; password_hash: string | null; limited: boolean }>('SELECT * FROM begin_operator_login($1)', [name])
    : { rows: [] }
  if (row?.limited) {
    await recordOperatorAuthFailure(row.account_id, 'limited')
    noteLimited('operator_login')
    throw Object.assign(new HttpError(429, 'LOGIN_LIMITED'), { retryAfter: 300 })
  }
  if (row && !row.password_hash && password.length >= 8) {
    const hash = await hashPassword(password)
    const { rows: [claimed] } = await db().query<{ account: string | null }>('SELECT claim_operator_password($1, $2) AS account', [name, hash])
    if (claimed.account && await openOperatorSession(claimed.account, hash)) {
      await rememberOperatorBrowser(name, known)
      return { first: true }
    }
  }
  const matched = await passwordMatches(password, row?.password_hash ?? await decoyHash)
  if (!row?.password_hash || !matched) {
    if (row) await recordOperatorAuthFailure(row.account_id, 'password')
    throw new HttpError(401, 'LOGIN_FAILED')
  }
  if (!await openOperatorSession(row.account_id, row.password_hash)) throw new HttpError(401, 'LOGIN_FAILED')
  await rememberOperatorBrowser(name, known)
  return { first: false }
}

async function refuse(accountId: string, kind: 'code' | 'limited'): Promise<never> {
  await recordOperatorAuthFailure(accountId, kind)
  throw new HttpError(401, 'OPERATOR_CODE_FAILED')
}

/**
 * The authenticator step of the sign-in, not asked for since 2026-12-06 (the route stays for turning it back on). Without an authenticator yet, `secret` is the key the browser made for the QR code and the
 * code proves the app has it; it is sealed with the server key and stored. Five tries in five minutes are counted before any code is
 * compared, a time step is taken once, and each failure is recorded.
 */
export async function verifyOperatorCode(accountId: string, input: Record<string, unknown>) {
  const { code, secret } = input
  if (typeof code !== 'string' || (secret !== undefined && typeof secret !== 'string')) throw new HttpError(400, 'INVALID_OPERATOR_CODE')
  if (!(await readOperatorRoles(accountId)).length) throw new HttpError(403, 'OPERATOR_ROLE_REQUIRED')
  const session = await operatorSessionDigest()
  if (!session) throw new HttpError(401, 'AUTH_REQUIRED')
  const { rows: [counted] } = await db().query<{ sealed: string | null }>('SELECT sealed FROM begin_operator_totp($1)', [accountId])
  if (!counted) return refuse(accountId, 'limited')
  let sealed = counted.sealed
  if (typeof secret === 'string') {
    if (sealed) throw new HttpError(409, 'OPERATOR_ALREADY_ENROLLED')
    if (matchingStep(secret, code) === undefined) return refuse(accountId, 'code')
    sealed = sealOperatorSecret(accountId, secret)
    const { rows: [row] } = await db().query<{ outcome: string }>('SELECT enroll_operator_totp($1, $2) AS outcome', [accountId, sealed])
    if (row.outcome === 'enrolled') throw new HttpError(409, 'OPERATOR_ALREADY_ENROLLED')
    if (row.outcome !== 'saved') throw new HttpError(403, 'OPERATOR_ROLE_REQUIRED')
  }
  const step = sealed ? matchingStep(openOperatorSecret(accountId, sealed), code) : undefined
  if (step === undefined) return refuse(accountId, 'code')
  const { rows: [result] } = await db().query<{ verified: boolean }>('SELECT finish_operator_totp($1, $2, $3) AS verified', [accountId, session, step])
  if (!result.verified) return refuse(accountId, 'code')
}

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'ROLE_VERSION_CHANGED'],
  last_super_admin: [409, 'LAST_SUPER_ADMIN'],
  self: [409, 'OWN_AUTHENTICATOR'],
  not_operator: [409, 'NOT_OPERATOR_ACCOUNT'],
  not_enrolled: [409, 'NOT_ENROLLED'],
  taken: [409, 'USERNAME_TAKEN'],
  invalid: [400, 'INVALID_ACCOUNT_CHANGE'],
}

function reasonInput(value: unknown) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 300) throw new HttpError(400, 'INVALID_ACCOUNT_CHANGE')
  return value.trim()
}

/**
 * A super administrator makes an operator account: username, roles and reason, and the first password the operator types on the same
 * screen. The account, its roles and their records are written in one transaction.
 */
export async function createOperatorAccount(actorId: string, input: Record<string, unknown>) {
  const name = username(input.username)
  if (!usernameRule.test(name)) throw new HttpError(400, 'INVALID_USERNAME')
  const roles = Array.isArray(input.roles) ? [...new Set(input.roles)] : []
  if (!roles.length || roles.length > operatorRoles.length || !roles.every(isOperatorRole)) throw new HttpError(400, 'INVALID_ROLES')
  const password = passwordInput(input.password)
  if (input.passwordAgain !== password) throw new HttpError(400, 'PASSWORD_MISMATCH')
  const reason = reasonInput(input.reason)
  const { rows: [row] } = await db().query<{ outcome: string; account_id: string | null }>(
    'SELECT * FROM create_operator_account($1, $2, $3, $4, $5)', [actorId, name, roles, await hashPassword(password), reason])
  if (row.outcome === 'created') return { accountId: row.account_id!, username: name }
  const error = errors[row.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected account outcome')
}

/** Every operator account with its roles, for a super administrator. */
export async function listOperatorAccounts(actorId: string) {
  const { rows } = await db().query<OperatorAccountRow>(
    `SELECT o.account_id AS "accountId", o.username, o.has_password AS "hasPassword", o.enrolled,
       ARRAY(SELECT role FROM account_roles r WHERE r.account_id = o.account_id AND role = ANY($2::text[]) ORDER BY role) AS roles,
       ARRAY(SELECT role FROM account_roles r WHERE r.account_id = o.account_id AND role <> ALL($2::text[]) ORDER BY role) AS "otherRoles"
     FROM operator_accounts o
     WHERE EXISTS (SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'super_admin')
     ORDER BY o.username LIMIT 500`, [actorId, operatorRoles])
  return rows
}

/** One operator account by username or account ID, with its role changes and account events. */
export async function readOperatorAccount(actorId: string, wanted: string) {
  const value = wanted.trim().toLowerCase()
  const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(value) ? value : null
  const { rows: [account] } = await db().query<OperatorAccount>(
    `SELECT o.account_id AS "accountId", o.username, o.has_password AS "hasPassword", o.enrolled, a.operator_role_version AS version,
       o.created_at AS "createdAt", account_name(o.created_by) AS "createdBy", o.moved_from AS "movedFrom",
       ARRAY(SELECT role FROM account_roles WHERE account_id = o.account_id AND role = ANY($4::text[]) ORDER BY role) AS roles,
       ARRAY(SELECT role FROM account_roles WHERE account_id = o.account_id AND role <> ALL($4::text[]) ORDER BY role) AS "otherRoles",
       coalesce((SELECT jsonb_agg(x.entry ORDER BY x.version DESC) FROM (
         SELECT role_version AS version, jsonb_build_object('version', role_version, 'actorId', actor_id, 'role', role,
           'granted', granted, 'reason', reason, 'occurredAt', occurred_at, 'actorName', account_name(actor_id)) AS entry
         FROM operator_role_audit WHERE account_id = o.account_id ORDER BY role_version DESC LIMIT 25
       ) x), '[]'::jsonb) AS audit,
       coalesce((SELECT jsonb_agg(e.entry ORDER BY e.at DESC) FROM ((
         SELECT occurred_at AS at, jsonb_build_object('key', 'account:' || audit_id, 'kind', action, 'actorId', actor_id,
           'actorName', account_name(actor_id), 'reason', reason, 'occurredAt', occurred_at) AS entry
         FROM operator_account_audit WHERE account_id = o.account_id ORDER BY audit_id DESC LIMIT 20
       ) UNION ALL (
         SELECT occurred_at, jsonb_build_object('key', 'enrollment:' || audit_id, 'kind', 'authenticator', 'actorId', actor_id,
           'actorName', account_name(actor_id), 'reason', reason, 'occurredAt', occurred_at)
         FROM operator_enrollment_audit WHERE account_id = o.account_id AND removed ORDER BY audit_id DESC LIMIT 20
       )) e), '[]'::jsonb) AS events
     FROM operator_accounts o JOIN accounts a USING (account_id)
     WHERE (o.account_id = $2::uuid OR o.username = $3)
       AND EXISTS (SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'super_admin')`,
    [actorId, id, value, operatorRoles],
  )
  return account
}

function versionAndReason({ version, reason }: Record<string, unknown>) {
  return typeof version === 'number' && Number.isSafeInteger(version) && version >= 1 && version <= 2_147_483_647 &&
    typeof reason === 'string' && reason.trim() !== '' && reason.length <= 300
}

/** A role given now, or for revoking only, a role no longer given (055 moved reward_admin with the others). */
const roleInput = (role: unknown, granted: unknown) => isOperatorRole(role) || (granted === false && typeof role === 'string' && /^[a-z_]{1,40}$/u.test(role))

/** Grants or revokes one role of an operator account with a reason, against the role version the screen read. */
export async function changeOperatorRole(actorId: string, accountId: string, input: Record<string, unknown>) {
  const { role, granted, version, reason } = input
  if (!roleInput(role, granted) || typeof granted !== 'boolean' || !versionAndReason(input)) {
    throw new HttpError(400, 'INVALID_ROLE_CHANGE')
  }
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT change_operator_account_role($1, $2, $3, $4, $5, $6) AS outcome', [actorId, accountId, role, granted, version, (reason as string).trim()],
  )
  if (result.outcome === 'changed' || result.outcome === 'unchanged') return { outcome: result.outcome }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected role change outcome')
}

/** Removes another operator's authenticator with a reason. Their sessions close and they register a new one at the next sign-in. */
export async function resetOperatorAuthenticator(actorId: string, accountId: string, input: Record<string, unknown>) {
  if (!versionAndReason(input)) throw new HttpError(400, 'INVALID_ENROLLMENT')
  const { rows: [result] } = await db().query<{ outcome: string }>(
    'SELECT reset_operator_totp($1, $2, $3, $4) AS outcome', [actorId, accountId, input.version, (input.reason as string).trim()],
  )
  if (result.outcome === 'reset') return { outcome: 'reset' }
  const error = errors[result.outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected enrollment outcome')
}

/** A name for this sign-in under which a tab keeps input that failed to save. A new sign-in gets a new name. */
export async function inputOwner(accountId: string) {
  const session = await operatorSessionDigest()
  return createHmac('sha256', process.env.LOCATIONQUEST_OFFER_KEY ?? 'local').update(`kept-input:${accountId}:${session?.toString('hex') ?? 'local'}`)
    .digest('base64url').slice(0, 16)
}
