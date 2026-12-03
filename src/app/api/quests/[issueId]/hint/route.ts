import { questHint } from '@/features/quest-hint/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { issueId } = await params
    return json(await questHint(actor.accountId, requireUuid(issueId), request))
  } catch (error) {
    return errorResponse(error)
  }
}
