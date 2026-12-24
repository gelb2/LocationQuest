import { ownedQuest } from '@/entities/quest/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    const actor = await requireActor()
    const { issueId } = await params
    const quest = await ownedQuest(actor.accountId, requireUuid(issueId))
    if (!quest) throw new HttpError(404, 'NOT_FOUND')
    return json(quest)
  } catch (error) {
    return errorResponse(error)
  }
}
