import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { ownedQuest } from '@/entities/quest/web.server'
import { HttpError, json } from '@/shared/http/response'
import { authorizationUrl, exchangeOpenRouterCode, explainWithOpenRouter } from './openrouter'

const lifetime = { pending: 300_000, result: 120_000 }
const cookieName = 'lq_ai_request'

type GuideScope = { accountId: string; issueId: string }
type Pending = GuideScope & { origin: string; state: string; verifier: string; until: number }
type Result = GuideScope & { status: number; body: { explanation: string } | { code: string }; until: number }

const pending = new Map<string, Pending>()
const results = new Map<string, Result>()

function cleanExpired() {
  for (const store of [pending, results]) {
    for (const [id, record] of store) if (record.until <= Date.now()) store.delete(id)
  }
}

async function activeQuest({ accountId, issueId }: GuideScope) {
  const quest = await ownedQuest(accountId, issueId)
  if (!quest) throw new HttpError(404, 'NOT_FOUND')
  if (quest.state !== 'issued' && quest.state !== 'needs_resubmission') {
    throw new HttpError(409, 'GUIDE_QUEST_CLOSED')
  }
  return quest
}

function cookiePath(issueId: string) {
  return '/api/quests/' + issueId + '/hint'
}

export async function startGuide(scope: GuideScope, origin: string) {
  await activeQuest(scope)
  cleanExpired()
  const jar = await cookies()
  const old = jar.get(cookieName)?.value
  if (old) {
    pending.delete(old)
    results.delete(old)
  }
  if (pending.size >= 32) throw new HttpError(429, 'GUIDE_BUSY')
  const verifier = randomBytes(32).toString('base64url')
  const nonce = randomBytes(32).toString('base64url')
  const state = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  pending.set(nonce, { ...scope, origin, state, verifier, until: Date.now() + lifetime.pending })
  jar.set(cookieName, nonce, {
    path: cookiePath(scope.issueId), httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'),
    maxAge: (lifetime.pending + lifetime.result) / 1000,
  })
  return new Response(null, {
    status: 303,
    headers: {
      Location: authorizationUrl(origin + cookiePath(scope.issueId), state, challenge).href,
      'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    },
  })
}

export async function finishGuide(issueId: string, request: Request, model: string) {
  cleanExpired()
  const nonce = (await cookies()).get(cookieName)?.value ?? ''
  const attempt = pending.get(nonce)
  const params = new URL(request.url).searchParams
  const code = params.get('code')
  if (!attempt || issueId !== attempt.issueId || request.headers.get('host') !== new URL(attempt.origin).host ||
      params.get('state') !== attempt.state || !code || code.length > 1024) {
    return returnToQuest(issueId)
  }
  pending.delete(nonce)

  let result: Pick<Result, 'status' | 'body'>
  try {
    const quest = await activeQuest(attempt)
    const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(8000)])
    const key = await exchangeOpenRouterCode(code, attempt.verifier, deadline)
    result = { status: 200, body: { explanation: await explainWithOpenRouter(model, key, quest.action, deadline) } }
  } catch (error) {
    result = error instanceof HttpError
      ? { status: error.status, body: { code: error.code } }
      : { status: 503, body: { code: 'GUIDE_UNAVAILABLE' } }
  }
  cleanExpired()
  if (results.size >= 32) results.delete(results.keys().next().value!)
  results.set(nonce, { ...result, accountId: attempt.accountId, issueId, until: Date.now() + lifetime.result })
  return returnToQuest(issueId)
}

function returnToQuest(issueId: string) {
  // Complete the external navigation before requesting the quest's SameSite=Strict session.
  const where = '/quests/' + issueId + '?ai=1'
  return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${where}"><title>미션으로 돌아가기</title><a href="${where}">미션으로 돌아가기</a></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    },
  })
}

export async function readGuideResult(scope: GuideScope) {
  cleanExpired()
  const nonce = (await cookies()).get(cookieName)?.value ?? ''
  const result = results.get(nonce)
  if (!result || result.accountId !== scope.accountId || result.issueId !== scope.issueId) {
    throw new HttpError(404, 'GUIDE_NOT_CONNECTED')
  }
  results.delete(nonce)
  return json(result.body, result.status)
}
