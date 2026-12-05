import { challenge, handleQuestMcp, mcpActor, mcpForRequest, ScopeNeeded } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    try {
      return await handleQuestMcp(request, config, await mcpActor(config, request))
    } catch (error) {
      if (error instanceof HttpError && (error.status === 401 || error.code === 'INSUFFICIENT_SCOPE')) {
        const failure = error.code === 'INSUFFICIENT_SCOPE' ? 'insufficient_scope' : error.code === 'INVALID_TOKEN' ? 'invalid_token' : undefined
        const response = json({ code: error.code }, error.status)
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
    mcpForRequest(request)
    return new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
