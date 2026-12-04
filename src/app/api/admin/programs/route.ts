import { createProgram } from '@/features/manage-programs/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    const result = await createProgram(actor.accountId, await parseJsonBody(request, 1024))
    refreshVisitors()
    return json({ programId: result.id }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
