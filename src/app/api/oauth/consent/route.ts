import { answerAuthorization, mcpForRequest, readAuthorizationRequest, redirectFacts } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// What the connect screen shows: the client's name, the host its answer goes to and the permission. Needs the game's sign-in.
export async function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    await requireActor()
    const read = await readAuthorizationRequest(config, new URL(request.url).searchParams)
    if ('error' in read) return json({ code: read.error }, 400)
    // The client's name is what it registered or its metadata document says, not checked; the screen shows the redirect host first,
    // warns for unknown hosts, and names the document's host for a metadata document client. The operator resource is its own grant.
    const operator = read.request.resource === config.operatorResource
    return json({ client: read.request.clientName, clientVerified: false, clientHost: read.request.clientHost ?? null,
      ...redirectFacts(read.request.redirectUri), scopes: read.request.scope.split(' '), operator })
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
    let body: { query?: unknown; allow?: unknown; scopes?: unknown }
    try { body = JSON.parse(text) } catch { throw new HttpError(400, 'INVALID_JSON') }
    if (typeof body.query !== 'string' || typeof body.allow !== 'boolean') throw new HttpError(400, 'INVALID_REQUEST')
    // `scopes`: the requested permissions the participant left on, when the screen lets joining or personal courses be switched off.
    if (body.scopes !== undefined && (!Array.isArray(body.scopes) || body.scopes.some(scope => typeof scope !== 'string'))) throw new HttpError(400, 'INVALID_REQUEST')
    const read = await readAuthorizationRequest(config, new URLSearchParams(body.query))
    if ('error' in read) return json({ code: read.error }, 400)
    return json({ redirect: await answerAuthorization(config, read.request, actor, body.allow, body.scopes as string[] | undefined) })
  } catch (error) {
    return errorResponse(error)
  }
}
