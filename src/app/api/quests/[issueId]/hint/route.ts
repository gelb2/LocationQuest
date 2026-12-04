import { configuredGuideModel, finishGuide, readGuideResult, startGuide } from '@/features/quest-hint/web.server'
import { errorResponse, HttpError, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    const { origin } = requireWriteOrigin(request)
    const actor = await requireActor()
    const issueId = requireUuid((await params).issueId)
    if (!configuredGuideModel()) throw new HttpError(404, 'NOT_FOUND')
    return await startGuide({ accountId: actor.accountId, issueId }, origin)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ issueId: string }> }) {
  try {
    const model = configuredGuideModel()
    if (!model) throw new HttpError(404, 'NOT_FOUND')
    const issueId = requireUuid((await params).issueId)
    if (new URL(request.url).searchParams.get('result') === '1') {
      const actor = await requireActor()
      return await readGuideResult({ accountId: actor.accountId, issueId })
    }
    return await finishGuide(issueId, request, model)
  } catch (error) {
    return errorResponse(error)
  }
}
