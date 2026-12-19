// 정본: [Cloudflare R2 지도 저장소](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
// What the proxy passes to the map store for a file. A rewrite passes every request header on unless told otherwise: the browser's
// cookies (the access cookie, the participant's and the operator's sessions) and an Authorization header would go to the store's host.
// The store holds files, so only reads go there. [보안 시험 기록](../../../../records/SECURITY-PROBE-20261213.md)
export const storeHeaders = ['accept', 'accept-encoding', 'if-modified-since', 'if-none-match', 'range', 'user-agent'] as const

/** The headers to send for a GET or HEAD, or undefined for any other method (the proxy answers 405). */
export function mapStoreHeaders(method: string, headers: Headers) {
  if (method !== 'GET' && method !== 'HEAD') return undefined
  // Next.js forwards every header when the list it is given is empty (16.5.0, measured 2026-12-13), so `accept` is always on it.
  const sent = new Headers({ accept: '*/*' })
  for (const name of storeHeaders) {
    const value = headers.get(name)
    if (value !== null) sent.set(name, value)
  }
  return sent
}

/**
 * The store's path for a map file the browser asks for. A file named by its content is where the app serves it; a list or manifest is
 * under the edition this deployment was built with (scripts/upload-map-store.mjs), so a release that fails after the upload, or the
 * deployment before it, keeps reading its own lists. Without an edition (a local check with LQ_MAP_ORIGIN) every file keeps its path.
 */
export function mapStorePath(pathname: string, edition: string) {
  return edition && !/[-/][0-9a-f]{12}\.[a-z0-9.]+$/u.test(pathname) ? `/editions/${edition}${pathname}` : pathname
}
