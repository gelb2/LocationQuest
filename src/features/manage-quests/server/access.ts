import 'server-only'
import type { PoolClient } from 'pg'
import { HttpError } from '@/shared/http/response'
import type { OperatorRole } from '@/shared/operator-roles'
import { readOperatorRoles, requireOperatorActor } from '@/shared/server/auth'
import { db } from '@/shared/server/postgres'

export const editorialRoles = ['quest_editor', 'quest_publisher'] as const

export async function editorActor(roles: readonly OperatorRole[] = editorialRoles) {
  const actor = await requireOperatorActor()
  if (!(await readOperatorRoles(actor.accountId)).some(role => roles.includes(role))) {
    throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
  }
  return actor
}

export async function withEditorialTransaction<T>(actor: string, roles: readonly OperatorRole[],
  action: (client: PoolClient) => Promise<T>) {
  const client = await db().connect()
  try {
    await client.query('BEGIN')
    const { rows: [locked] } = await client.query<{ allowed: boolean }>('SELECT lock_quest_operator($1, $2) AS allowed', [actor, roles])
    if (!locked.allowed) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
    const result = await action(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
