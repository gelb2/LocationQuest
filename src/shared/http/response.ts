// 정본: [Next.js 요청과 저장 코드](../../../WEB-ARCHITECTURE-CANON.md#nextjs-요청과-저장-코드)
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code)
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    const response = json({ code: error.code }, error.status)
    // A limit says when the count starts again.
    const after = (error as HttpError & { retryAfter?: number }).retryAfter
    if (after) response.headers.set('Retry-After', String(after))
    return response
  }
  // Messages and details can hold submitted values. The SQL state and routine name cannot.
  const { code, routine, name } = error instanceof Error ? error as Error & { code?: string; routine?: string } : {}
  // PostgreSQL refuses a NUL letter: the caller's text, not a failure of ours.
  if (code === '22021' || code === '22P05') return json({ code: 'INVALID_TEXT' }, 400)
  console.error('LocationQuest request failed', name ?? typeof error, code ?? '', routine ?? '')
  return json({ code: 'TEMPORARY_ERROR' }, 503)
}

export function requireUuid(value: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(value)) {
    throw new HttpError(400, 'INVALID_ID')
  }
  return value.toLowerCase()
}

/** The same key on a repeated request gives the first answer again. */
export function requestKey(request: Request) {
  const key = request.headers.get('idempotency-key')
  if (!key || !/^[A-Za-z0-9._-]{1,128}$/u.test(key)) throw new HttpError(400, 'INVALID_REQUEST_KEY')
  return key
}
