// 정본: [Cloudflare R2 지도 저장소](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
// What the proxy passes to the map store for a file. A rewrite passes every request header on unless told otherwise: the browser's
// cookies (the access cookie, the participant's and the operator's sessions) and an Authorization header would go to the store's host.
// The store holds files, so only reads go there. [보안 시험 기록](../../../../records/SECURITY-PROBE-20261213.md)
export const storeHeaders = ['accept', 'accept-encoding', 'if-modified-since', 'if-none-match', 'range', 'user-agent'] as const

/** The headers to send for a GET or HEAD, or undefined for any other method (the proxy answers 405). */
export function mapStoreHeaders(method: string, headers: Headers) {
  if (method !== 'GET' && method !== 'HEAD') return undefined
  const sent = new Headers()
  for (const name of storeHeaders) {
    const value = headers.get(name)
    if (value !== null) sent.set(name, value)
  }
  return sent
}
