import { aiConnectionPage, endAiConnection, endAllAiConnections, mcpConfig } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// The AI hosts the participant connected, with a live token, for the record screen. ?before=<createdAt of the last one> pages on.
export async function GET(request: Request) {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    const before = new URL(request.url).searchParams.get('before')
    if (before !== null && Number.isNaN(Date.parse(before))) throw new HttpError(400, 'INVALID_REQUEST')
    return json(await aiConnectionPage((await requireActor()).accountId, before))
  } catch (error) {
    return errorResponse(error)
  }
}

// Ends one (?id=<connection>) or, with ?all=1, every one: their tokens stop at once.
export async function DELETE(request: Request) {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    const actor = await requireActor(), search = new URL(request.url).searchParams
    if (search.get('all') === '1') return json({ ended: await endAllAiConnections(actor.accountId) })
    const ended = await endAiConnection(actor.accountId, requireUuid(search.get('id') ?? ''))
    return json({ ended })
  } catch (error) {
    return errorResponse(error)
  }
}
