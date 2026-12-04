import { createHash, timingSafeEqual } from 'node:crypto'
import { inspectEvidence } from '@/features/inspect-evidence/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'

export const runtime = 'nodejs'

const digest = (value: string) => createHash('sha256').update(value).digest()

export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET
    const supplied = request.headers.get('authorization') ?? ''
    if (!secret || secret.length < 32 || !timingSafeEqual(digest(supplied), digest('Bearer ' + secret))) {
      throw new HttpError(404, 'NOT_FOUND')
    }
    const outcomes = await inspectEvidence()
    if (!outcomes) throw new HttpError(503, 'INSPECTION_UNAVAILABLE')
    return json(outcomes)
  } catch (error) {
    return errorResponse(error)
  }
}
