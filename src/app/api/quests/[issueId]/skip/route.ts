import { skipPlace } from '@/features/skip-place/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const issueId = requireUuid((await params).issueId)
    const { reason } = await parseJsonBody(request, 200)
    return json(await skipPlace(actor.accountId, issueId, reason))
  } catch (error) {
    return errorResponse(error)
  }
}
