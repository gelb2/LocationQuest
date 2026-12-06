import { readBoundedBody } from '@/shared/server/object-storage'
import { maxSourceBytes } from '@/features/manage-sources/datasets'
import { receiveSource, sourceActor } from '@/features/manage-sources/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const type = request.headers.get('content-type') ?? ''
    if (!['application/json', 'application/zip', 'text/csv'].some(kind => type.startsWith(kind))) throw new HttpError(415, 'JSON_OR_ZIP_REQUIRED')
    const actor = await sourceActor(['place_admin'])
    const result = await receiveSource(actor.accountId, new URL(request.url).searchParams, await readBoundedBody(request, maxSourceBytes))
    return json({ snapshotId: result.snapshotId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
