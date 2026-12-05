import { issueTokens, mcpForRequest, openly, readForm } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// OAuth 2.1 token endpoint for public clients. Errors are RFC 6749 JSON; nothing is cached. Counted by client, not by network:
// AI hosts call from shared addresses.
export async function POST(request: Request) {
  try {
    const config = mcpForRequest(request)
    const form = await readForm(request)
    const client = form.get('client_id')
    await limitRequests('mcp_token', client && /^lqc_[A-Za-z0-9_-]{32}$/u.test(client) ? 'client:' + client : request)
    return openly(json(await issueTokens(config, form)))
  } catch (error) {
    if (error instanceof HttpError && 'oauth' in error) return openly(json({ error: error.code }, 400))
    // RFC 6749-shaped body for a limit, with when to try again.
    if (error instanceof HttpError && error.status === 429) {
      const response = json({ error: 'temporarily_unavailable', error_description: 'too many requests' }, 429)
      response.headers.set('Retry-After', String((error as HttpError & { retryAfter?: number }).retryAfter ?? 3600))
      return openly(response)
    }
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
