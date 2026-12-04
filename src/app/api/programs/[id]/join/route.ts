import { joinProgram, startAnonymously } from '@/features/anonymous-account/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { readActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const program = requireUuid((await params).id)
    const accountId = (await readActor())?.accountId ?? await startAnonymously()
    await joinProgram(accountId, program)
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
