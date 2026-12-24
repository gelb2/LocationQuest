import { uploadPhoto } from '@/features/submit-evidence/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function PUT(request: Request, { params }: { params: Promise<{ issueId: string; sessionId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    await limitRequests('photo', actor.accountId)
    const { issueId, sessionId } = await params
    await uploadPhoto(request, actor.accountId, requireUuid(issueId), requireUuid(sessionId))
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
