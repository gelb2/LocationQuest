import { answerLocation } from '@/features/own-data/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function PUT(request: Request) {
  try {
    requireWriteOrigin(request)
    const { accountId } = await requireActor()
    const { agreed } = await parseJsonBody(request, 64)
    if (typeof agreed !== 'boolean') throw new HttpError(400, 'INVALID_BODY')
    await answerLocation(accountId, agreed)
    return json({ agreed })
  } catch (error) {
    return errorResponse(error)
  }
}
