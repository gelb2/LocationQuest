import { registerParticipant } from '@/features/manage-programs/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'PROGRAM_OPERATOR_REQUIRED')
    const program = requireUuid((await params).id)
    const result = await registerParticipant(actor.accountId, program, await parseJsonBody(request, 1024))
    return json({ participationId: result.id }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
