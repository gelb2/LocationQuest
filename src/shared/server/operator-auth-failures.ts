// 정본: [변경·접속 기록](../../../OPERATOR-SECURITY-CANON.md#변경접속-기록)
import 'server-only'
import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { db } from './postgres'
import { networkOf } from './request-limit'

/**
 * Keeps a failed operator sign-in. The database keeps it only for an account that holds an operator role, so a participant's
 * wrong password leaves nothing. The network is stored as a keyed hash.
 */
export async function recordOperatorAuthFailure(accountId: string, kind: 'password' | 'code' | 'enrollment' | 'limited') {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  const address = networkOf((await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? '')
  const network = key && address ? createHmac('sha256', key).update(`operator-auth:${address}`).digest() : null
  await db().query('SELECT record_operator_auth_failure($1, $2, $3)', [accountId, kind, network])
}
