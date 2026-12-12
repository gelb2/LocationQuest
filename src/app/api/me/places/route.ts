import { fullGame } from '@/shared/service'
import { finishedPlaces } from '@/entities/quest/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The map shows where this participant has been. A visitor without a session has been nowhere yet. */
export async function GET() {
  try {
    const actor = await readActor()
    // While the game is paused the map marks no visits (src/shared/service.ts).
    const places = actor && fullGame() ? await finishedPlaces(actor.accountId) : []
    return json({ places: places.map(({ place, latitude, longitude }) => ({ name: place, latitude, longitude })) })
  } catch (error) {
    return errorResponse(error)
  }
}
