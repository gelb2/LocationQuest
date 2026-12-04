import { errorResponse, HttpError } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { returnPath } from '@/shared/server/web-session/return-path'
import { signInUrl } from '@/shared/server/web-session/sign-in'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = webSignInConfig()
    if (!config) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    if (request.headers.get('origin') !== config.origin) throw new HttpError(403, 'ORIGIN_DENIED')
    const search = new URL(request.url).searchParams
    const mode = search.get('mode')
    if (mode !== null && mode !== 'operator' && mode !== 'link') throw new HttpError(400, 'INVALID_SIGN_IN_MODE')
    if (mode === 'operator' && !config.operatorAcr) throw new HttpError(404, 'NOT_FOUND')
    const link = mode === 'link' ? (await requireActor()).accountId : undefined
    let location
    try {
      location = await signInUrl(config, mode === 'operator', returnPath(search.get('next')), link)
    } catch {
      location = '/?signin=retry'
    }
    return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
