import { handleOperatorMcp } from '@/features/quest-mcp/server/operator-tools'
import { challenge, draftScope, mcpForRequest, mcpGet, operatorActor } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'

// The operator resource for an editor's AI app (cms:draft). [운영 MCP](../../../../USER-LLM-CANON.md#운영-mcp)
export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    try {
      return await handleOperatorMcp(request, config, await operatorActor(config, request))
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) {
        await limitRequests('mcp_unauthorized', request)
        const response = json({ code: error.code, url: config.origin + '/admin/connect' }, 401)
        response.headers.set('WWW-Authenticate', challenge(config, error.code === 'INVALID_TOKEN' ? 'invalid_token' : undefined, draftScope,
          undefined, config.operatorMetadata))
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
    // A browser opening the address goes to the operator site's AI connections.
    return mcpGet(mcpForRequest(request), request, '/admin/connect')
  } catch (error) {
    return errorResponse(error)
  }
}
