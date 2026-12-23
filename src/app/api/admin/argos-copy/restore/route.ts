import { bodyLimit, restoreCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    const actor = await superAdmin(request, true)
    return json(await restoreCopy(actor, await parseJsonBody(request, bodyLimit)), 201)
  } catch (error) {
    return errorResponse(error)
  }
}
