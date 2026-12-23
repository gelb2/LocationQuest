import { copyHistory, superAdmin } from '@/features/manage-argos-copy/web.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await superAdmin(request, false)
    return json({ versions: await copyHistory(new URL(request.url).searchParams.get('id') ?? '') })
  } catch (error) {
    return errorResponse(error)
  }
}
