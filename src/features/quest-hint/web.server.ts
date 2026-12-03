import 'server-only'
import { ownedQuest } from '@/entities/quest/web.server'
import { HttpError } from '@/shared/http/response'
import { explainWithOpenRouter } from './server/openrouter'

export function configuredGuideModel() {
  if (process.env.VERCEL || process.env.LOCATIONQUEST_OPENROUTER_GUIDE !== '1') return undefined
  const model = process.env.LOCATIONQUEST_OPENROUTER_MODEL?.trim()
  return model && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/iu.test(model) ? model : undefined
}

export async function questHint(accountId: string, issueId: string, request: Request) {
  const model = configuredGuideModel()
  if (!model) throw new HttpError(404, 'NOT_FOUND')
  const quest = await ownedQuest(accountId, issueId)
  if (!quest) throw new HttpError(404, 'NOT_FOUND')
  if (quest.state !== 'issued' && quest.state !== 'needs_resubmission') {
    throw new HttpError(409, 'GUIDE_QUEST_CLOSED')
  }
  const explanation = await explainWithOpenRouter(model, request.headers.get('authorization'), quest.action, request.signal)
  return { explanation }
}
