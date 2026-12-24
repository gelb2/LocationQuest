import { participantRecord } from '@/entities/quest/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function GET() {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    return json(await participantRecord((await requireActor()).accountId))
  } catch (error) {
    return errorResponse(error)
  }
}
