import { listBuildings } from '@/features/manage-buildings/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    return json(await listBuildings(new URL(request.url).searchParams))
  } catch (error) {
    return errorResponse(error)
  }
}
