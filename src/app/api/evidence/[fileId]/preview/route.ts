import { ownedPreview } from '@/entities/evidence/web.server'
import { errorResponse, HttpError, requireUuid } from '@/shared/http/response'
import { readActor, readOperator } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function GET(request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  try {
    // A verified photo reviewer on the operator site, or the participant who took the photo.
    const [operator, actor] = await Promise.all([readOperator(), readActor()])
    if (!actor && !operator?.operatorVerified) throw new HttpError(401, 'AUTH_REQUIRED')
    const id = requireUuid((await params).fileId)
    // Each small picture is a transformation. While the game is paused only an operator's lists ask for one.
    const small = new URL(request.url).searchParams.get('size') === 'small' && (fullGame() || !!operator?.operatorVerified)
    const bytes = operator?.operatorVerified
      ? await ownedPreview(operator.accountId, id, true, small).catch(error => {
        if (actor && error instanceof HttpError && error.status === 404) return ownedPreview(actor.accountId, id, false, small)
        throw error
      })
      : await ownedPreview(actor!.accountId, id, false, small)
    return new Response(new Uint8Array(bytes), { headers: {
      'Content-Type': small ? 'image/webp' : 'image/jpeg',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
