import { joinProgram, startAnonymously } from '@/features/anonymous-account/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { readActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const program = requireUuid((await params).id)
    let accountId = (await readActor())?.accountId
    if (!accountId) {
      await limitRequests('join', request)
      accountId = await startAnonymously()
    }
    await joinProgram(accountId, program)
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
