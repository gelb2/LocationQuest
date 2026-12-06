import { accountProfile } from '@/entities/account/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/**
 * What the participant header shows: the signed-up nickname, or nothing. Without a sign-in cookie it answers without the database, so the
 * pages made ahead stay as they are. [UI](../../../../../design/UI-CANON.md#화면-배치)
 */
export async function GET() {
  try {
    const actor = await readActor()
    const nickname = actor ? (await accountProfile(actor.accountId))?.nickname ?? null : null
    return json({ nickname, playing: !!actor })
  } catch (error) {
    return errorResponse(error)
  }
}
