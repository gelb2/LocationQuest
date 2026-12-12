import { fullGame } from '@/shared/service'
import { startAnonymously } from '@/features/anonymous-account/web.server'
import { inviteDigest, joinWithInvite, normalizeInviteCode, requireOpenInvite } from '@/features/manage-programs/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

/** Joins the program of an invite code. A visitor without an account gets one only when the code lets them in. [초대 코드](../../../../../OPERATOR-SECURITY-CANON.md#초대-코드) */
export async function POST(request: Request) {
  // Paused with the game: accounts are made by an AI app's connection (src/shared/service.ts).
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const code = normalizeInviteCode((await parseJsonBody(request, 512)).code)
    if (!code) throw new HttpError(400, 'INVALID_INVITE_CODE')
    const digest = inviteDigest(code)
    let accountId = (await readActor())?.accountId
    if (!accountId) {
      await limitRequests('join', request)
      await requireOpenInvite(digest)
      accountId = await startAnonymously()
    }
    const result = await joinWithInvite(accountId, digest)
    return json(result.body, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
