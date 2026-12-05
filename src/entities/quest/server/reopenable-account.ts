// 정본: [연결 화면과 내 기록](../../../../USER-LLM-CANON.md#연결-화면과-내-기록)
import 'server-only'
import { db } from '@/shared/server/postgres'

/**
 * True when the account can be opened again from another browser: a nickname, a linked SNS or a sign-in other than the browser's own.
 * The AI connect screen connects only such an account, so an AI app is not tied to a record that disappears with this browser.
 */
export async function reopenableAccount(accountId: string) {
  const { rows: [row] } = await db().query<{ reopenable: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM account_credentials WHERE account_id = $1)
       OR EXISTS (SELECT 1 FROM accounts WHERE account_id = $1 AND cardinality(sns_ids) > 0)
       OR EXISTS (SELECT 1 FROM participant_web_identities WHERE account_id = $1 AND issuer <> 'anonymous') AS reopenable`, [accountId])
  return row.reopenable
}
