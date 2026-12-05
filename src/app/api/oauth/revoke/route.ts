import { mcpForRequest, openly, readForm, revokeToken } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'

export const runtime = 'nodejs'

// RFC 7009: the host ends its connection. The answer is the same for a token that is not known.
export async function POST(request: Request) {
  try {
    mcpForRequest(request)
    await revokeToken(await readForm(request))
    return openly(new Response(null, { status: 200 }))
  } catch (error) {
    if (error instanceof HttpError && 'oauth' in error) return openly(json({ error: error.code }, 400))
    return openly(errorResponse(error))
  }
}

export const OPTIONS = () => openly(new Response(null, { status: 204 }))
