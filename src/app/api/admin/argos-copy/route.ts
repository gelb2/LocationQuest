import { asKind, bodyLimit, listCopy, saveCopy, superAdmin } from '@/features/manage-argos-copy/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await superAdmin(request, false)
    return json(await listCopy(asKind(new URL(request.url).searchParams.get('kind'))))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await superAdmin(request, true)
    const saved = await saveCopy(actor, await parseJsonBody(request, bodyLimit))
    return 'errors' in saved ? json({ code: 'INVALID_ITEM', ...saved }, 400) : json(saved, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
