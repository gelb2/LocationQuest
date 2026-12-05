import { mcpForRequest, readAuthorizationRequest } from '@/features/quest-mcp/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

// The host opens this in the participant's browser. A valid request goes to the game's connect screen with the same query,
// which shows the client and asks; a bad one goes back to the client's redirect address once that address is known.
export async function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    const url = new URL(request.url)
    const read = await readAuthorizationRequest(config, url.searchParams)
    const location = 'redirect' in read ? read.redirect : config.origin + '/account/connect?' + url.searchParams.toString()
    return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch (error) {
    return errorResponse(error)
  }
}
