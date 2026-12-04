import { finishedPlaces } from '@/entities/quest/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The map shows where this participant has been. A visitor without a session has been nowhere yet. */
export async function GET() {
  try {
    const actor = await readActor()
    const places = actor ? await finishedPlaces(actor.accountId) : []
    return json({ places: places.map(({ place, latitude, longitude }) => ({ name: place, latitude, longitude })) })
  } catch (error) {
    return errorResponse(error)
  }
}
