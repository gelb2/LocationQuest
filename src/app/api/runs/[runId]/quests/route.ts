import { issueNextQuest } from '@/features/start-quest/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const length = request.headers.get('content-length')
    if ((length && length !== '0') || request.headers.has('transfer-encoding')) {
      throw new HttpError(400, 'UNEXPECTED_BODY')
    }
    const { runId } = await params
    const result = await issueNextQuest(actor.accountId, requireUuid(runId), request.headers.get('idempotency-key'))
    return json(result.body, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
