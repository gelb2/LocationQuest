import { publishCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    return json(await publishCopy(await superAdmin(request, true)), 201)
  } catch (error) {
    return errorResponse(error)
  }
}
