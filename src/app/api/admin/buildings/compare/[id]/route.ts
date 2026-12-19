import { privatePicture } from '@/features/manage-buildings/web.server'
import { errorResponse, HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const { bytes, type } = await privatePicture('compare', requireUuid((await params).id))
    return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
  } catch (error) {
    return errorResponse(error)
  }
}
