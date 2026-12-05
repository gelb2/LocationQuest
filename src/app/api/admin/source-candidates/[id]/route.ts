import { decideCandidate, sourceActor } from '@/features/manage-sources/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await sourceActor(['place_admin'])
    return json(await decideCandidate(actor.accountId, (await params).id, await parseJsonBody(request, 2048)))
  } catch (error) {
    return errorResponse(error)
  }
}
