import { tryPhoto } from '@/features/inspect-evidence/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { maxEvidenceBytes, readBoundedBody } from '@/shared/server/object-storage'
import { limitRequests } from '@/shared/server/request-limit'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    await limitRequests('check', request)
    await limitRequests('checks', 'everyone')
    return json(await tryPhoto(await readBoundedBody(request, maxEvidenceBytes)))
  } catch (error) {
    return errorResponse(error)
  }
}
