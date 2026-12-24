import { openSession } from '@/features/submit-evidence/web.server'
import { errorResponse, json, requestKey, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    await limitRequests('photo', actor.accountId)
    const { issueId } = await params
    const result = await openSession(actor.accountId, requireUuid(issueId), requestKey(request))
    return json(result.view, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
