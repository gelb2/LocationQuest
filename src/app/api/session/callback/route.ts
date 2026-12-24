import { errorResponse, HttpError, json } from '@/shared/http/response'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { completeSignIn } from '@/shared/server/web-session/sign-in'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    const config = webSignInConfig()
    if (!config || request.headers.get('host') !== new URL(config.origin).host) {
      throw new HttpError(404, 'NOT_FOUND')
    }
    const { outcome, next } = await completeSignIn(config, request).catch(() => ({ outcome: 'retry' as const, next: undefined }))
    // Commit a same-origin document before opening a session-protected page.
    const destinations = { ok: next ?? '/', unlinked: '/?signin=unlinked', retry: '/?signin=retry',
      linked: '/account?sns=linked', taken: '/account?sns=taken' }
    const location = destinations[outcome]
    return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${location}"><title>게임으로 돌아가기</title><a href="${location}">게임으로 돌아가기</a></html>`, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
