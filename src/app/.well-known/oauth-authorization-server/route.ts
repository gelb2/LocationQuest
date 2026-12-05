import { authorizationMetadata, mcpForRequest, openly } from '@/features/quest-mcp/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

// RFC 8414. AI hosts read it from other sites.
export function GET(request: Request) {
  try {
    return openly(Response.json(authorizationMetadata(mcpForRequest(request))))
  } catch (error) {
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
