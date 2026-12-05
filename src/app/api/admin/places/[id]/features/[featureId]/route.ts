import { recordFieldCheck } from '@/features/manage-places/field-checks.server'
import { prepareEvidencePreview } from '@/features/inspect-evidence/server/evidence-image.mjs'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Records a field check of the feature: a photo taken at the photo point and its outcome. [현장 확인](../../../../../../../../SOURCE-PIPELINE-CANON.md#현장-확인) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string; featureId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const { id, featureId } = await params
    const { status, body } = await recordFieldCheck(actor.accountId, requireUuid(id), requireUuid(featureId), request, prepareEvidencePreview)
    return json(body, status)
  } catch (error) {
    return errorResponse(error)
  }
}
