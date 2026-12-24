import { claimReward } from '@/features/claim-reward/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ awardId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { awardId } = await params
    const result = await claimReward(actor.accountId, requireUuid(awardId))
    return json(result.body, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
