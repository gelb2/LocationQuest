import { addFeatureOnSite } from '@/features/manage-places/field-checks.server'
import { prepareEvidencePreview } from '@/features/inspect-evidence/server/evidence-image.mjs'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Adds a feature seen on site, with a photo taken at the photo point. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const { status, body } = await addFeatureOnSite(actor.accountId, requireUuid((await params).id), request, prepareEvidencePreview)
    return json(body, status)
  } catch (error) {
    return errorResponse(error)
  }
}
