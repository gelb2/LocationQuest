import { errorResponse, json } from '@/shared/http/response'
import { openLocalSession } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    await openLocalSession(request)
    return json({ authenticated: true })
  } catch (error) {
    return errorResponse(error)
  }
}
