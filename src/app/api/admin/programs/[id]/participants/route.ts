import { registerParticipant } from '@/features/manage-programs/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    const program = requireUuid((await params).id)
    const result = await registerParticipant(actor.accountId, program, await parseJsonBody(request, 1024))
    return json({ participationId: result.id }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
