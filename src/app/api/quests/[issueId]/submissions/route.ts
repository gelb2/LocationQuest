import { after } from 'next/server'
import { inspectAcceptedEvidence } from '@/features/inspect-evidence/web.server'
import { finalizePhoto, readLocation, submissionKey } from '@/features/submit-evidence/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { readBoundedBody } from '@/shared/server/object-storage'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const { issueId } = await params
    const body = await readBoundedBody(request, 1024)
    let sessionId, reported
    try {
      const value = JSON.parse(body.toString('utf8'))
      if (typeof value?.sessionId !== 'string' || Object.keys(value).some(key => !['sessionId', 'location'].includes(key))) throw new Error()
      reported = value.location
      sessionId = requireUuid(value.sessionId)
    } catch {
      throw new HttpError(400, 'INVALID_SUBMISSION')
    }
    const result = await finalizePhoto(actor.accountId, requireUuid(issueId), sessionId, submissionKey(request), readLocation(reported))
    if (result.status === 201) after(inspectAcceptedEvidence)
    return json(result.receipt, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
