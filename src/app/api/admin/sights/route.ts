import { saveSights, sightsPage, sightsVersion } from '@/features/manage-seoul-sights/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { courseAdmin, courseBodyLimits } from '@/shared/server/map-course'

export const runtime = 'nodejs'

/** The saved changes and the list of versions, or the content of one version with `?revision=`. */
export async function GET(request: Request) {
  try {
    await courseAdmin(request, false)
    const revision = new URL(request.url).searchParams.get('revision')
    return json(revision === null ? await sightsPage() : await sightsVersion(revision))
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const actor = await courseAdmin(request, true)
    const saved = await saveSights(actor, await parseJsonBody(request, courseBodyLimits.sights))
    return 'errors' in saved ? json({ code: 'INVALID_COURSE', ...saved }, 400) : json(saved, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
