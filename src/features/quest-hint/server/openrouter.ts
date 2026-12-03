import 'server-only'
import { HttpError } from '@/shared/http/response'
import { guideInstructions } from '../model/guide-prompt'

const api = 'https://openrouter.ai/api/v1'

type KeyInfo = {
  limit?: number | null
  limit_remaining?: number | null
  is_management_key?: boolean
  is_provisioning_key?: boolean
}

type ChatResult = { choices?: Array<{ message?: { content?: unknown } }> }

async function readProviderJson(url: string, options: RequestInit) {
  let response: Response
  try {
    response = await fetch(url, { ...options, cache: 'no-store', redirect: 'error' })
  } catch {
    throw new HttpError(503, 'GUIDE_UNAVAILABLE')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    if (response.status === 401 || response.status === 403) throw new HttpError(422, 'GUIDE_KEY_INVALID')
    if (response.status === 402) throw new HttpError(402, 'GUIDE_CREDIT')
    if (response.status === 429) throw new HttpError(429, 'GUIDE_BUSY')
    throw new HttpError(503, 'GUIDE_UNAVAILABLE')
  }
  try {
    return await response.json()
  } catch {
    throw new HttpError(503, 'GUIDE_UNAVAILABLE')
  }
}

export async function explainWithOpenRouter(model: string, authorization: string | null, action: string, signal: AbortSignal) {
  // Only the key supplied with this request may authorize either provider call.
  const key = authorization?.match(/^Bearer (sk-or-v1-[A-Za-z0-9_-]{8,160})$/iu)?.[1]
  if (!key) throw new HttpError(400, 'GUIDE_KEY_REQUIRED')
  if (!action.trim() || action.length > 1600) throw new HttpError(422, 'GUIDE_INPUT_LENGTH')
  const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(8000)])
  const info: { data?: KeyInfo } | null = await readProviderJson(api + '/key', { headers, signal: deadline })
  const data = info?.data
  if (data?.is_management_key !== false || data.is_provisioning_key !== false) {
    throw new HttpError(422, 'GUIDE_KEY_INVALID')
  }
  if (typeof data.limit !== 'number' || !Number.isFinite(data.limit) || data.limit <= 0) {
    throw new HttpError(422, 'GUIDE_KEY_LIMIT')
  }
  if (typeof data.limit_remaining !== 'number' || !Number.isFinite(data.limit_remaining) || data.limit_remaining <= 0) {
    throw new HttpError(402, 'GUIDE_CREDIT')
  }

  const result: ChatResult | null = await readProviderJson(api + '/chat/completions', {
    method: 'POST',
    headers,
    signal: deadline,
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: guideInstructions }, { role: 'user', content: action }],
      max_completion_tokens: 240,
      stream: false,
      provider: { data_collection: 'deny', allow_fallbacks: false, require_parameters: true },
    }),
  })
  const explanation = result?.choices?.[0]?.message?.content
  if (typeof explanation !== 'string' || !explanation.trim()) throw new HttpError(503, 'GUIDE_UNAVAILABLE')
  return explanation.trim().slice(0, 800)
}
