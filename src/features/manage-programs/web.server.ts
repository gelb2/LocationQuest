// 정본: [프로그램과 참가자](../../../OPERATOR-SECURITY-CANON.md#프로그램과-참가자)
import 'server-only'
import { findAccount } from '@/entities/account/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'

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
