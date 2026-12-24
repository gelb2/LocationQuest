import { expireOwnedQuest } from '@/entities/quest/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const current = await expireOwnedQuest(actor.accountId, requireUuid((await params).issueId))
    if (!current) throw new HttpError(404, 'NOT_FOUND')
    return json(current)
  } catch (error) {
    return errorResponse(error)
  }
}
