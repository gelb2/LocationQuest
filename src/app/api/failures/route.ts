import { recordFailures } from '@/features/screen-failures/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { limitFailures } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    limitFailures(request)
    const { failures } = await parseJsonBody(request, 2000)
    await recordFailures(request.headers.get('user-agent') ?? '', failures)
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
