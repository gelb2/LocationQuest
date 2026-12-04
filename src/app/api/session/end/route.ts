import { errorResponse } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { closeWebSession } from '@/shared/server/web-session/store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    await closeWebSession()
    return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
