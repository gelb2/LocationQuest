import { openSession, submissionKey } from '@/features/submit-evidence/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { issueId } = await params
    const result = await openSession(actor.accountId, requireUuid(issueId), submissionKey(request))
    return json(result.view, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
