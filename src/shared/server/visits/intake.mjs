// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// Reads one signal of game-map/src/visits.js. What leaves here has no address of the page before, no User-Agent and no whole network address.

const steps = new Set(['open', 'explore', 'battle'])
export const devices = ['phone', 'tablet', 'desktop']
export const sources = ['direct', 'search', 'social', 'internal', 'other']
const bodyLimit = 512
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
const programs = /bot\b|crawl|spider|slurp|headless|phantom|selenium|puppeteer|playwright|python|curl|wget|java\/|go-http|okhttp|axios|node-fetch/iu

/** IPv4 as it is, the customer's /64 of IPv6. Kept in memory for a quarter of an hour and never stored. */
export const networkOf = address => address.includes(':') && !/^::ffff:\d/iu.test(address) ? address.split(':').slice(0, 4).join(':') : address

async function shortBody(request) {
  const reader = request.body?.getReader(), parts = []
  let size = 0
  for (;;) {
    const { done, value } = await (reader?.read() ?? { done: true })
    if (done) return Buffer.concat(parts).toString('utf8')
    size += value.byteLength
    if (size > bodyLimit) { await reader.cancel(); return }
    parts.push(value)
  }
}

/**
 * @param {Request} request @param {{ origin: string, address: string, country?: string }} from
 * @returns {Promise<{ status: number } | { seen: import('./store.mjs').Seen }>}
 */
export async function readVisit(request, { origin, address, country }) {
  if (request.method !== 'POST') return { status: 405 }
  const site = request.headers.get('sec-fetch-site')
  if (request.headers.get('origin') !== origin || (site && site !== 'same-origin')) return { status: 403 }
  if (Number(request.headers.get('content-length')) > bodyLimit) return { status: 413 }
  const text = await shortBody(request)
  if (text === undefined) return { status: 413 }
  let sent
  try { sent = JSON.parse(text) } catch { return { status: 400 } }
  if (!sent || typeof sent !== 'object' || typeof sent.id !== 'string' || !uuid.test(sent.id) || !steps.has(sent.step) ||
      !devices.includes(sent.device) || !sources.includes(sent.source)) return { status: 400 }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lq-visit:' + sent.id))
  return { seen: {
    browser: Buffer.from(hash, 0, 16).toString('hex'), step: sent.step, device: sent.device, source: sent.source,
    country: /^[A-Z]{2}$/u.test(country ?? '') && country !== 'XX' ? country : '??',
    auto: sent.auto === true ? 'driver' : programs.test(request.headers.get('user-agent') ?? '') ? 'name' : '',
    network: networkOf(address),
  } }
}
