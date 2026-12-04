import { verifyOperatorCode } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor, requireWebOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    const actor = await requireActor()
    await verifyOperatorCode(actor.accountId, await parseJsonBody(request, 1024))
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
