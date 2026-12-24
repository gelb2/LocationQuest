import { discardSession } from '@/features/submit-evidence/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function DELETE(request: Request, { params }: { params: Promise<{ issueId: string; sessionId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { issueId, sessionId } = await params
    await discardSession(actor.accountId, requireUuid(issueId), requireUuid(sessionId))
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
