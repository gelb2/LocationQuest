import { claimReward } from '@/features/claim-reward/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ awardId: string }> }) {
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
