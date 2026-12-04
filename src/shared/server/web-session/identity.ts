import 'server-only'
import { db } from '../postgres'

export async function registeredWebAccount(issuer: string, subject: string) {
  const { rows: [identity] } = await db().query<{ accountId: string }>(
    `SELECT account_id AS "accountId" FROM participant_web_identities
     WHERE issuer = $1 AND subject = $2`,
    [issuer, subject],
  )
  return identity?.accountId
}
