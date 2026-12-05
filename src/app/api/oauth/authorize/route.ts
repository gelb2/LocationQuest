import { mcpForRequest } from '@/features/quest-mcp/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

// The host opens this in the participant's browser. It goes to the game's connect screen with the same query, which checks the request,
// shows what is wrong or asks. Nothing here sends the browser to an address the request names: that would be an open redirect.
export async function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    const location = config.origin + '/account/connect?' + new URL(request.url).searchParams.toString()
    return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch (error) {
    return errorResponse(error)
  }
}
