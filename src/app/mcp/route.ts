import { handleQuestMcp } from '@/features/quest-mcp/server/transport'
import { challenge, mcpActor, mcpForRequest, mcpGet, ScopeNeeded } from '@/features/quest-mcp/web.server'
import { missionSeconds, walk, walkGridReady } from '@/entities/quest/walk'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'

// Personal courses are measured on the city walk grid with the registration's time limits. [개인 코스](../../../USER-LLM-CANON.md#개인-코스)
const measure = { ready: walkGridReady, walkMeters: (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) => walk(a, b).meters, missionSeconds }

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    try {
      return await handleQuestMcp(request, config, await mcpActor(config, request), measure)
    } catch (error) {
      // Refused tokens are counted by network, so guessing tokens from one place stops; good calls are not counted here.
      if (error instanceof HttpError && error.status === 401) await limitRequests('mcp_unauthorized', request)
      if (error instanceof HttpError && (error.status === 401 || error.code === 'INSUFFICIENT_SCOPE')) {
        const failure = error.code === 'INSUFFICIENT_SCOPE' ? 'insufficient_scope' : error.code === 'INVALID_TOKEN' ? 'invalid_token' : undefined
        // Where the person connects again. Sign-up is closed (PAUSE-TODO-PLAN H): no sign-up link.
        const response = json({ code: error.code, url: config.origin + '/account/ai' }, error.status)
        response.headers.set('WWW-Authenticate', challenge(config, failure, error instanceof ScopeNeeded ? error.scope : undefined))
        return response
      }
      throw error
    }
  } catch (error) {
    return errorResponse(error)
  }
}

export function GET(request: Request) {
  try {
    // A browser opening the address goes to the participant's connect guide.
    return mcpGet(mcpForRequest(request), request, '/account/ai')
  } catch (error) {
    return errorResponse(error)
  }
}
