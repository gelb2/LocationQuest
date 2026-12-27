import { toursPage, saveTours } from '@/features/manage-seoul-tours/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { courseAdmin, courseBodyLimits } from '@/shared/server/map-course'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await courseAdmin(request, false)
    return json(await toursPage())
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await courseAdmin(request, true)
    const saved = await saveTours(actor, await parseJsonBody(request, courseBodyLimits.tours))
    return 'errors' in saved ? json({ code: 'INVALID_COURSE', ...saved }, 400) : json(saved, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
