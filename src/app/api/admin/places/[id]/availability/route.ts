import { changePlaceAvailability } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    return json(await changePlaceAvailability(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 4096)))
  } catch (error) {
    return errorResponse(error)
  }
}
