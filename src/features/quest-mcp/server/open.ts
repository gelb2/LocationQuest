import 'server-only'

/** Answers AI hosts may read from any site: no cookies are read and nothing private is in them. Never cached. */
export function openly(response: Response) {
  const headers = new Headers(response.headers)
  headers.set('Access-Control-Allow-Origin', '*')
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Protocol-Version')
  headers.set('Access-Control-Expose-Headers', 'WWW-Authenticate, Retry-After')
  headers.set('Cache-Control', 'no-store')
  return new Response(response.body, { status: response.status, headers })
}
