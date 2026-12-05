import { mcpForRequest, openly, registerClient } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// RFC 7591 for an AI host's own client. Counted by network, generously: the same name and addresses reuse the client registered before.
export async function POST(request: Request) {
  try {
    mcpForRequest(request)
    await limitRequests('mcp_client', request)
    const text = await request.text()
    if (text.length > 4096) throw new HttpError(413, 'REQUEST_TOO_LARGE')
    let body: unknown
    try { body = JSON.parse(text) } catch { throw new HttpError(400, 'invalid_client_metadata') }
    return openly(json(await registerClient(body), 201))
  } catch (error) {
    if (error instanceof HttpError && error.status === 400) return openly(json({ error: error.code }, 400))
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
