import { errorResponse, json } from '@/shared/http/response'
import { localVisits } from '@/shared/server/visits'
import { readVisit } from '@/shared/server/visits/intake.mjs'

export const runtime = 'nodejs'

// A local server's stand-in: on Cloudflare the worker answers this address before the app (cloudflare/worker.mjs).
export async function POST(request: Request) {
  try {
    const store = localVisits()
    const read = await readVisit(request, { origin: 'http://' + request.headers.get('host'), address: '' })
    if ('status' in read) return json({ code: 'VISIT_REFUSED' }, read.status)
    if (store?.visit(read.seen) === 'limited') return json({ code: 'TOO_MANY_REQUESTS' }, 429)
    return new Response(null, { status: 204 })
  } catch (error) {
    return errorResponse(error)
  }
}
