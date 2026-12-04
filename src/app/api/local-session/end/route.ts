import { errorResponse } from '@/shared/http/response'
import { closeLocalSession } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    await closeLocalSession(request)
    return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return errorResponse(error)
  }
}
