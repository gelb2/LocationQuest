import { closeAccount } from '@/features/own-data/web.server'
import { removeOwnPhotos } from '@/features/remove-photos/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export const runtime = 'nodejs'

/** Closes this participant's account after its photos are gone. */
export async function DELETE(request: Request) {
  try {
    requireWriteOrigin(request)
    const { accountId } = await requireActor()
    let outcome = await closeAccount(accountId)
    if (outcome === 'photos_left') {
      await removeOwnPhotos(accountId, null)
      outcome = await closeAccount(accountId)
    }
    if (outcome !== 'closed') throw new HttpError(409, outcome.toUpperCase())
    refreshVisitors()
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
