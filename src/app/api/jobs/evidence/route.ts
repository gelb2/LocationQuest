import { createHash, timingSafeEqual } from 'node:crypto'
import { inspectAndClean } from '@/features/inspect-evidence/web.server'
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
    const outcomes = await inspectAndClean()
    if (!outcomes) throw new HttpError(503, 'INSPECTION_UNAVAILABLE')
    if ('skipped' in outcomes) throw new HttpError(409, 'JOB_RUNNING')
    return json(outcomes)
  } catch (error) {
    return errorResponse(error)
  }
}
