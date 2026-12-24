import { argosCoursePage, saveArgosCourse } from '@/features/manage-argos-course/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { courseAdmin, courseBodyLimit } from '@/shared/server/map-course'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    await courseAdmin(request, false)
    return json(await argosCoursePage())
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await courseAdmin(request, true)
    const saved = await saveArgosCourse(actor, await parseJsonBody(request, courseBodyLimit))
    return 'errors' in saved ? json({ code: 'INVALID_COURSE', ...saved }, 400) : json(saved, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
