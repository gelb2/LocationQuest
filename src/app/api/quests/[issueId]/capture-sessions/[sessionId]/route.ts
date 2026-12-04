import { discardSession } from '@/features/submit-evidence/web.server'
import { errorResponse, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function DELETE(request: Request, { params }: { params: Promise<{ issueId: string; sessionId: string }> }) {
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
