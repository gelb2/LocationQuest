import { errorResponse } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { closeOperatorSession } from '@/shared/server/web-session/operator-store'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    await closeOperatorSession()
    return new Response(null, { status: 303, headers: { Location: '/admin/login', 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
