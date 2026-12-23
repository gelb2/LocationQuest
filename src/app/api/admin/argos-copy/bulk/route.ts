import { bodyLimit, bulkCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const actor = await superAdmin(request, true)
    return json(await bulkCopy(actor, await parseJsonBody(request, bodyLimit)))
  } catch (error) {
    return errorResponse(error)
  }
}
