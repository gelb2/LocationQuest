import { draftScope, mcpForRequest, openly } from '@/features/quest-mcp/web.server'
import { errorResponse } from '@/shared/http/response'

export const runtime = 'nodejs'

// RFC 9728 for the operator resource: its own address and cms:draft alone. [운영 MCP](../../../../../../USER-LLM-CANON.md#운영-mcp)
export function GET(request: Request) {
  try {
    const config = mcpForRequest(request)
    return openly(Response.json({
      resource: config.operatorResource, authorization_servers: [config.issuer], scopes_supported: [draftScope],
      bearer_methods_supported: ['header'], resource_name: 'LocationQuest 운영',
    }))
  } catch (error) {
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
