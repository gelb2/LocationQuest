import { countOwnPhotos, removeOwnPhotos } from '@/features/remove-photos/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** `?photo=` narrows both calls to one photo. */
function chosen(request: Request) {
  const photo = new URL(request.url).searchParams.get('photo')
  return photo === null ? null : requireUuid(photo)
}

export async function GET(request: Request) {
  try {
    return json(await countOwnPhotos((await requireActor()).accountId, chosen(request)))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request) {
  try {
    requireWriteOrigin(request)
    return json(await removeOwnPhotos((await requireActor()).accountId, chosen(request)))
  } catch (error) {
    return errorResponse(error)
  }
}
