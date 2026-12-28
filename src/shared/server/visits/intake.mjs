// 정본: [방문 통계](../../../../OPERATOR-SECURITY-CANON.md#방문-통계)
// Reads one signal of game-map/src/visits.js. What leaves here has no address of the page before, no User-Agent and no whole network address.

import { snapshotKeys, sources, uuid, validSnapshot } from './snapshot.mjs'
export { sources }
const fields = new Set(['id', 'auto', 'source', 'step', 'device', ...snapshotKeys])
const steps = new Set(['open', 'explore', 'battle'])
export const devices = ['phone', 'tablet', 'desktop']
const bodyLimit = 512
const programs = /bot\b|crawl|spider|slurp|headless|phantom|selenium|puppeteer|playwright|python|curl|wget|java\/|go-http|okhttp|axios|node-fetch/iu

/** IPv4 as it is, the customer's /64 of IPv6. Kept in memory for a quarter of an hour and never stored. */
export const networkOf = address => address.includes(':') && !/^::ffff:\d/iu.test(address) ? address.split(':').slice(0, 4).join(':') : address

// iOS browsers can include Safari as a compatibility token. Prefer the specific
// product, and allow either a versioned token or a bare product name.
/** @type {[RegExp, string][]} */
const families = [
  [/(?:^|\s)Edg(?:e|A|iOS)?(?=\/|\s|$)/iu, 'Edge'],
  [/(?:^|\s)SamsungBrowser(?=\/|\s|$)/iu, 'Samsung Internet'],
  [/(?:^|\s)(?:Firefox|FxiOS)(?=\/|\s|$)/iu, 'Firefox'],
  [/(?:^|\s)(?:Chrome|CriOS)(?=\/|\s|$)/iu, 'Chrome'],
  [/(?:^|\s)Safari(?=\/|\s|$)/iu, 'Safari'],
]

function familyOf(agent) {
  return families.find(([token]) => token.test(agent))?.[1] ?? 'other'
}

async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Buffer.from(hash, 0, 16).toString('hex')
}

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
  let snapshot
  const agent = request.headers.get('user-agent') ?? ''
  if (snapshotKeys.some(key => key in sent)) {
    if (!validSnapshot(sent) || typeof sent.auto !== 'boolean' || Object.keys(sent).some(key => !fields.has(key)) ||
        (sent.step !== 'open' && !sent[sent.step]) || (sent.step === 'open' && (sent.explore || sent.battle))) return { status: 400 }
    const { day, explore, battle, view2d, view3d, armory, seconds, frames, ms, slow } = sent
    snapshot = { day, page: await digest('lq-page:' + sent.page), family: familyOf(agent), explore, battle, view2d, view3d, armory, seconds, frames, ms, slow }
  }
  return { seen: {
    ...(snapshot && { snapshot }),
    browser: await digest('lq-visit:' + sent.id), step: sent.step, device: sent.device, source: sent.source,
    country: /^[A-Z]{2}$/u.test(country ?? '') && country !== 'XX' ? country : '??',
    auto: sent.auto === true ? 'driver' : programs.test(agent) ? 'name' : '',
    network: networkOf(address),
  } }
}
