import { mcpForRequest, openly, personalScope, playScope, questJoinScope, questReadScope } from '@/features/quest-mcp/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

// RFC 9728: where the MCP resource sends a host for a token.
export function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    return openly(Response.json({
      resource: config.resource, authorization_servers: [config.issuer],
      scopes_supported: [questReadScope, questJoinScope, personalScope, playScope], bearer_methods_supported: ['header'], resource_name: 'LocationQuest',
    }))
  } catch (error) {
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
