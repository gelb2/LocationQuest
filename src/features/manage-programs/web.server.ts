// 정본: [프로그램과 참가자](../../../OPERATOR-SECURITY-CANON.md#프로그램과-참가자)
import 'server-only'
import { createHmac, randomBytes } from 'node:crypto'
import { findAccount } from '@/entities/account/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import type { ProgramInvite } from './contract'

const errors: Record<string, [number, string]> = {
  forbidden: [403, 'PROGRAM_OPERATOR_REQUIRED'],
  invalid: [400, 'INVALID_PROGRAM'],
  conflict: [409, 'PROGRAM_CHANGED'],
  not_found: [404, 'NOT_FOUND'],
}

function outcome(status: string) {
  if (status === 'created') return 201
  if (status === 'existing') return 200
  const error = errors[status]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected program outcome')
}

export async function createProgram(actor: string, input: Record<string, unknown>) {
  const { id, name, openJoin = false } = input
  if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || name.length > 120 || typeof openJoin !== 'boolean') {
    throw new HttpError(400, 'INVALID_PROGRAM')
  }
  const program = requireUuid(id)
  const { rows: [result] } = await db().query<{ status: string }>(
    'SELECT create_quest_program($1, $2, $3, $4) AS status', [actor, program, name.trim(), openJoin],
  )
  return { status: outcome(result.status), id: program }
}

export async function registerParticipant(actor: string, program: string, input: Record<string, unknown>) {
  if (typeof input.accountId !== 'string') throw new HttpError(400, 'INVALID_PROGRAM')
  const account = await findAccount(input.accountId)
  if (!account) throw new HttpError(404, 'NOT_FOUND')
  const { rows: [result] } = await db().query<{ outcome: string; id: string }>(
    'SELECT * FROM register_quest_participant($1, $2, $3)', [actor, program, account],
  )
  return { status: outcome(result.outcome), id: result.id }
}

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** Ten characters from 32 (50 random bits), shown as two groups of five. */
export function newInviteCode() {
  const bytes = randomBytes(10)
  const code = [...bytes].map(byte => alphabet[byte & 31]).join('')
  return code.slice(0, 5) + '-' + code.slice(5)
}

/** What a participant types: case, spaces and dashes do not matter, and I, L and O read as 1, 1 and 0. */
export function normalizeInviteCode(value: unknown) {
  if (typeof value !== 'string' || value.length > 40) return undefined
  const code = value.toUpperCase().replace(/[\s-]/gu, '').replace(/[IL]/gu, '1').replace(/O/gu, '0')
  return /^[0-9A-HJKMNP-TV-Z]{10}$/u.test(code) ? code : undefined
}

export function inviteDigest(code: string) {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  if (!key) throw new Error('Invite codes need the signing key')
  return createHmac('sha256', key).update('program-invite:v1:' + code).digest()
}


export async function listInvites() {
  const { rows } = await db().query<ProgramInvite>(
    `SELECT invite_id AS id, program_id AS "programId", max_uses AS "maxUses", used_count AS "usedCount", expires_at AS "expiresAt",
       created_at AS "createdAt", coalesce((SELECT nickname FROM account_credentials WHERE account_id = created_by), created_by::text) AS "createdBy",
       revoked_at AS "revokedAt", revoke_reason AS "revokeReason"
     FROM program_invites ORDER BY created_at DESC, invite_id LIMIT 50`)
  return rows
}

const inviteErrors: Record<string, [number, string]> = {
  forbidden: [403, 'SUPER_ADMIN_REQUIRED'],
  invalid: [400, 'INVALID_INVITE'],
  not_found: [404, 'NOT_FOUND'],
  conflict: [409, 'INVITE_CHANGED'],
}

function inviteOutcome(outcome: string) {
  const error = inviteErrors[outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected invite outcome')
}

/** A new code, shown once. The request ID makes a repeated request fail instead of making a second code. */
export async function createInvite(actor: string, program: string, input: Record<string, unknown>) {
  const { id, maxUses, expiresAt } = input
  const expires = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN
  if (typeof id !== 'string' || typeof maxUses !== 'number' || !Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000 || Number.isNaN(expires)) {
    throw new HttpError(400, 'INVALID_INVITE')
  }
  const code = newInviteCode()
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT create_program_invite($1, $2, $3, $4, $5, $6) AS outcome',
    [actor, requireUuid(id), program, inviteDigest(code.replace('-', '')), maxUses, new Date(expires)])
  if (row.outcome !== 'created') inviteOutcome(row.outcome)
  return { id, code }
}

export async function revokeInvite(actor: string, invite: string, input: Record<string, unknown>) {
  if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 500) throw new HttpError(400, 'INVALID_REASON')
  const { rows: [row] } = await db().query<{ outcome: string }>('SELECT revoke_program_invite($1, $2, $3) AS outcome', [actor, invite, input.reason.trim()])
  if (row.outcome === 'revoked' || row.outcome === 'unchanged') return { outcome: row.outcome }
  inviteOutcome(row.outcome)
}

const joinErrors: Record<string, [number, string]> = {
  invalid: [404, 'INVITE_NOT_FOUND'],
  expired: [410, 'INVITE_EXPIRED'],
  revoked: [410, 'INVITE_REVOKED'],
  used_up: [409, 'INVITE_USED_UP'],
  too_many: [429, 'INVITE_ATTEMPTS'],
  not_found: [401, 'AUTH_REQUIRED'],
}

function joinOutcome(outcome: string): never {
  const error = joinErrors[outcome]
  if (error) throw new HttpError(...error)
  throw new Error('Unexpected join outcome')
}

/** For a visitor without an account: stops before one is made when the code would not let them in. */
export async function requireOpenInvite(digest: Buffer) {
  const { rows: [row] } = await db().query<{ state: string }>('SELECT program_invite_state($1) AS state', [digest])
  if (row.state !== 'open') joinOutcome(row.state)
}

export async function joinWithInvite(accountId: string, digest: Buffer) {
  const { rows: [row] } = await db().query<{ outcome: string; joined_program: string | null }>(
    'SELECT * FROM redeem_program_invite($1, $2)', [accountId, digest])
  if (row.outcome !== 'joined' && row.outcome !== 'existing') joinOutcome(row.outcome)
  const { rows: [course] } = await db().query<{ id: string }>(
    'SELECT run_id AS id FROM course_runs WHERE program_id = $1 AND paused_at IS NULL ORDER BY course_version DESC, run_id LIMIT 1', [row.joined_program])
  return { status: row.outcome === 'joined' ? 201 : 200, body: { outcome: row.outcome, programId: row.joined_program, runId: course?.id ?? null } }
}
