import { aiConnectionPage, endAiConnection, mcpConfig } from '@/features/quest-mcp/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { readOperatorRoles, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** An editor or publisher, who may connect an AI app to save drafts. */
async function editorial() {
  const operator = await requireOperatorActor()
  if (!(await readOperatorRoles(operator.accountId)).some(role => role === 'quest_editor' || role === 'quest_publisher')) {
    throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
  }
  return operator
}

// The AI apps this operator connected to the operator resource from the operator site. Ending one stops its tokens at once.
export async function GET() {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    return json(await aiConnectionPage((await editorial()).accountId))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(request: Request) {
  try {
    if (!mcpConfig()) throw new HttpError(404, 'NOT_FOUND')
    requireWriteOrigin(request)
    const operator = await editorial()
    return json({ ended: await endAiConnection(operator.accountId, requireUuid(new URL(request.url).searchParams.get('id') ?? '')) })
  } catch (error) {
    return errorResponse(error)
  }
}
