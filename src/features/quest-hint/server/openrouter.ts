import 'server-only'
import { HttpError } from '@/shared/http/response'
import { guideInstructions } from '../model/guide-prompt'

const api = 'https://openrouter.ai/api/v1'
const usdLimit = 0.10
const expiryMs = 60 * 60 * 1000

export function authorizationUrl(callback: string, state: string, challenge: string) {
  const url = new URL('https://openrouter.ai/auth')
  url.search = new URLSearchParams({
    callback_url: callback, state, code_challenge: challenge, code_challenge_method: 'S256',
    limit: usdLimit.toFixed(2), expiration: '1-hour',
  }).toString()
  return url
}

type KeyInfo = {
  expires_at?: string | null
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

export async function exchangeOpenRouterCode(code: string, verifier: string, signal: AbortSignal) {
  const result: { key?: unknown } | null = await readProviderJson(api + '/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
    signal,
  })
  const key = result?.key
  if (typeof key !== 'string' || !/^sk-or-v1-[A-Za-z0-9_-]{8,160}$/u.test(key)) {
    throw new HttpError(503, 'GUIDE_UNAVAILABLE')
  }
  return key
}

export async function explainWithOpenRouter(model: string, key: string, action: string, signal: AbortSignal) {
  if (!action.trim() || action.length > 2400) throw new HttpError(422, 'GUIDE_INPUT_LENGTH')
  const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
  const info: { data?: KeyInfo } | null = await readProviderJson(api + '/key', { headers, signal })
  const data = info?.data
  if (data?.is_management_key !== false || data.is_provisioning_key !== false) {
    throw new HttpError(422, 'GUIDE_KEY_INVALID')
  }
  const validFor = Date.parse(data.expires_at ?? '') - Date.now()
  if (typeof data.limit !== 'number' || !Number.isFinite(data.limit) || data.limit <= 0 || data.limit > usdLimit ||
      !Number.isFinite(validFor) || validFor <= 0 || validFor > expiryMs + 5000) {
    throw new HttpError(422, 'GUIDE_KEY_LIMIT')
  }
  if (typeof data.limit_remaining !== 'number' || !Number.isFinite(data.limit_remaining) || data.limit_remaining <= 0) {
    throw new HttpError(402, 'GUIDE_CREDIT')
  }

  const result: ChatResult | null = await readProviderJson(api + '/chat/completions', {
    method: 'POST',
    headers,
    signal,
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
