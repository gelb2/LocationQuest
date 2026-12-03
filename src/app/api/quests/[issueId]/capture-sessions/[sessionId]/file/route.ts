import { uploadPhoto } from '@/features/submit-evidence/web.server'
import { errorResponse, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function PUT(request: Request, { params }: { params: Promise<{ issueId: string; sessionId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { issueId, sessionId } = await params
    await uploadPhoto(request, actor.accountId, requireUuid(issueId), requireUuid(sessionId))
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
