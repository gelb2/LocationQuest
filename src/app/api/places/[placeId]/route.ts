import { publicPlace } from '@/features/manage-places/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ placeId: string }> }) {
  try {
    return json(await publicPlace(requireUuid((await params).placeId)))
  } catch (error) {
    return errorResponse(error)
  }
}
