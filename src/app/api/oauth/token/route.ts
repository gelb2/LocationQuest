import { issueTokens, mcpForRequest, openly, readForm } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// OAuth 2.1 token endpoint for public clients. Errors are RFC 6749 JSON; nothing is cached.
export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    await limitRequests('mcp_token', request)
    return openly(json(await issueTokens(config, await readForm(request))))
  } catch (error) {
    if (error instanceof HttpError && 'oauth' in error) return openly(json({ error: error.code }, 400))
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
