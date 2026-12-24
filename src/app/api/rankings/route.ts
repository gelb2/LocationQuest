import { questRanking } from '@/entities/quest/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    const course = new URL(request.url).searchParams.get('course')
    const runId = course === null ? null : requireUuid(course)
    const entries = await questRanking((await readActor())?.accountId ?? null, runId)
    if (!entries) throw new HttpError(404, 'NOT_FOUND')
    return json({ entries })
  } catch (error) {
    return errorResponse(error)
  }
}
