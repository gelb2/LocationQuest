import { answerAuthorization, mcpForRequest, readAuthorizationRequest } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// What the connect screen shows: the client's name, the host its answer goes to and the permission. Needs the game's sign-in.
export async function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    await requireActor()
    const read = await readAuthorizationRequest(config, new URL(request.url).searchParams)
    if ('redirect' in read) throw new HttpError(400, 'INVALID_REQUEST')
    return json({ client: read.request.clientName, redirectHost: new URL(read.request.redirectUri).host, scopes: read.request.scope.split(' ') })
  } catch (error) {
    return errorResponse(error)
  }
}

// The participant's answer from the connect screen: { query: <the authorize query>, allow: true|false }. Returns where to go next.
export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    requireWriteOrigin(request)
    const actor = await requireActor()
    const text = await request.text()
    if (text.length > 8192) throw new HttpError(413, 'REQUEST_TOO_LARGE')
    let body: { query?: unknown; allow?: unknown }
    try { body = JSON.parse(text) } catch { throw new HttpError(400, 'INVALID_JSON') }
    if (typeof body.query !== 'string' || typeof body.allow !== 'boolean') throw new HttpError(400, 'INVALID_REQUEST')
    const read = await readAuthorizationRequest(config, new URLSearchParams(body.query))
    if ('redirect' in read) return json({ redirect: read.redirect })
    return json({ redirect: await answerAuthorization(config, read.request, actor.accountId, body.allow) })
  } catch (error) {
    return errorResponse(error)
  }
}
