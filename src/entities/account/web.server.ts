// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정)
import 'server-only'
import { db } from '@/shared/server/postgres'
import { serviceProvider } from '@/shared/server/provider'
import type { LocationAnswer } from './contract'

/** Nothing is asked until the location terms are published. */
export async function locationAnswer(accountId: string): Promise<LocationAnswer> {
  if (!serviceProvider()) return 'yes'
  const { rows: [row] } = await db().query<{ agreed: boolean | null }>('SELECT location_agreed AS agreed FROM accounts WHERE account_id = $1', [accountId])
  return row?.agreed == null ? 'ask' : row.agreed ? 'yes' : 'no'
}

export async function accountProfile(accountId: string) {
  const { rows: [row] } = await db().query<{ nickname: string | null; snsIds: string[]; operatorReady: boolean }>(
    `SELECT credential.nickname, account.sns_ids AS "snsIds", coalesce(credential.operator_ready, false) AS "operatorReady"
     FROM accounts account LEFT JOIN account_credentials credential USING (account_id) WHERE account_id = $1`, [accountId],
  )
  return row
}

/** Accepts an account ID or a registered nickname. */
export async function findAccount(value: string) {
  const name = value.trim()
  if (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(name)) return name.toLowerCase()
  const { rows: [row] } = await db().query<{ id: string }>(
    'SELECT account_id AS id FROM account_credentials WHERE lower(nickname) = lower($1)', [name],
  )
  return row?.id
}
