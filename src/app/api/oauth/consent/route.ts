import { answerAuthorization, mcpForRequest, readAuthorizationRequest, redirectFacts, signupFirst } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readActor, readOperator, requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { startAnonymously } from '@/features/anonymous-account/web.server'
import { fullGame } from '@/shared/service'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// What the connect screen shows: the client's name, the host its answer goes to and the permission. Needs the game's sign-in,
// or the operator site's for the operator resource.
export async function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    const search = new URL(request.url).searchParams
    await signedIn(config, search.get('resource'))
    const read = await readAuthorizationRequest(config, search)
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
    const text = await request.text()
    if (text.length > 8192) throw new HttpError(413, 'REQUEST_TOO_LARGE')
    let body: { query?: unknown; allow?: unknown; scopes?: unknown }
    try { body = JSON.parse(text) } catch { throw new HttpError(400, 'INVALID_JSON') }
    if (typeof body.query !== 'string' || typeof body.allow !== 'boolean') throw new HttpError(400, 'INVALID_REQUEST')
    // `scopes`: the requested permissions the participant left on, when the screen lets joining or personal courses be switched off.
    if (body.scopes !== undefined && (!Array.isArray(body.scopes) || body.scopes.some(scope => typeof scope !== 'string'))) throw new HttpError(400, 'INVALID_REQUEST')
    const search = new URLSearchParams(body.query)
    // While the game is paused an AI app's connection is where a participant's account is made (src/shared/service.ts).
    const making = !fullGame() && body.allow && search.get('resource') !== config.operatorResource && !await readActor()
    const actor = making ? undefined : await signedIn(config, search.get('resource'))
    const read = await readAuthorizationRequest(config, search)
    if ('error' in read) return json({ code: read.error }, 400)
    if (making) {
      // A new account, as every other start without one: counted by network (`join`). The address is public, so without the count a
      // script made an account, a session and a grant on every call. [보안 시험 기록](../../../../../records/SECURITY-PROBE-20261213.md)
      await limitRequests('join', request)
      return json({ redirect: await answerAuthorization(config, read.request, { accountId: await startAnonymously() }, true, body.scopes as string[] | undefined) })
    }
    return json({ redirect: await answerAuthorization(config, read.request, actor!, body.allow, body.scopes as string[] | undefined) })
  } catch (error) {
    // An account with neither a nickname nor an SNS sign-in gets the connect screen's own words.
    if (error instanceof HttpError && error.code === 'SIGNUP_REQUIRED') return json({ code: error.code, message: signupFirst }, 403)
    return errorResponse(error)
  }
}

/**
 * The operator resource is approved from the operator site's sign-in, the participant's resource from the game's. Read before the
 * request is checked, so nobody signed in makes the server fetch a client's metadata document.
 */
async function signedIn(config: ReturnType<typeof mcpForRequest>, resource: string | null) {
  if (resource !== config.operatorResource) return requireActor()
  const operator = await readOperator()
  if (!operator) throw new HttpError(401, 'AUTH_REQUIRED')
  return operator
}
