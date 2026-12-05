import { aiConnections, endAiConnection, mcpConfig } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// The AI hosts the participant connected, for the record screen.
export async function GET() {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    return json({ connections: await aiConnections((await requireActor()).accountId) })
  } catch (error) {
    return errorResponse(error)
  }
}

// Ends one: every token of it stops at once. ?id=<connection>
export async function DELETE(request: Request) {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    const actor = await requireActor()
    const ended = await endAiConnection(actor.accountId, requireUuid(new URL(request.url).searchParams.get('id') ?? ''))
    return json({ ended })
  } catch (error) {
    return errorResponse(error)
  }
}
