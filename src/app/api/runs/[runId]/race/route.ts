import { enterRace } from '@/entities/quest/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const code = new URL(request.url).searchParams.get('with') ?? ''
    if (!/^[0-9a-f]{12}$/u.test(code)) throw new HttpError(400, 'INVALID_CODE')
    await enterRace(actor.accountId, requireUuid((await params).runId), code)
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
