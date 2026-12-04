import { participantRecord } from '@/entities/quest/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET() {
  try {
    return json(await participantRecord((await requireActor()).accountId))
  } catch (error) {
    return errorResponse(error)
  }
}
