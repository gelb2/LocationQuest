import { pendingPlaceSubmissions } from '@/features/manage-places/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const actor = await requireActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    return json(await pendingPlaceSubmissions())
  } catch (error) {
    return errorResponse(error)
  }
}
