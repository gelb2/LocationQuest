export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code)
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return json({ code: error.code }, error.status)
  // Messages and details can hold submitted values. The SQL state and routine name cannot.
  const { code, routine, name } = error instanceof Error ? error as Error & { code?: string; routine?: string } : {}
  console.error('LocationQuest request failed', name ?? typeof error, code ?? '', routine ?? '')
  return json({ code: 'TEMPORARY_ERROR' }, 503)
}

export function requireUuid(value: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(value)) {
    throw new HttpError(400, 'INVALID_ID')
  }
  return value.toLowerCase()
}
