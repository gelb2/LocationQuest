import { checkPhoto } from '@/features/manage-places/field-checks.server'
import { errorResponse, HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The photo of a field check, for place administrators. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const small = new URL(request.url).searchParams.get('size') === 'small'
    const bytes = await checkPhoto(requireUuid((await params).id), small)
    return new Response(new Uint8Array(bytes), { headers: {
      'Content-Type': small ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
