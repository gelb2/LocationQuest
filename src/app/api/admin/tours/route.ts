import { saveTours, toursPage, toursVersion } from '@/features/manage-seoul-tours/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { courseCheckHeader } from '@/shared/course-editor'
import { courseAdmin, courseBodyLimits, courseEditorRevision } from '@/shared/server/map-course'

export const runtime = 'nodejs'

/** The saved list with the list of versions, or the content of one version with `?revision=`. */
export async function GET(request: Request) {
  try {
    await courseAdmin(request, 'tours', false)
    if (request.headers.get(courseCheckHeader) === '1') return json(await courseEditorRevision('tours'))
    const revision = new URL(request.url).searchParams.get('revision')
    return json(revision === null ? await toursPage() : await toursVersion(revision))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await courseAdmin(request, 'tours', true)
    const saved = await saveTours(actor, await parseJsonBody(request, courseBodyLimits.tours))
    return 'errors' in saved ? json({ code: 'INVALID_COURSE', ...saved }, 400) : json(saved, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
