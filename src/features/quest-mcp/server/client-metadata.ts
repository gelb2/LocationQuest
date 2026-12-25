// 정본: [클라이언트 ID 메타데이터 문서](../../../../USER-LLM-CANON.md#클라이언트-id-메타데이터-문서)
// A client ID that is an HTTPS address names the client's own metadata document (CIMD). The authorization server fetches it, so the
// fetch must not reach this network: HTTPS on port 443 only, a host name that resolves to public addresses only (checked on the
// address the connection then uses), no redirects, 5 KB and 3 seconds at most. Answers are kept 10 minutes, refusals 1 minute.
// Only node: modules, so the check can load this file on its own. A worker fetches with worker-fetch.ts.
import { lookup as resolve, type LookupAddress } from 'node:dns'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'

export interface ClientMetadata { clientId: string; name: string; redirects: string[] }
export class ClientMetadataRefused extends Error {}

const blocked = new BlockList()
// IANA special-purpose ranges: this network, private, shared (CGNAT), loopback, link-local (cloud metadata), protocol assignments,
// documentation, 6to4 relay, benchmarking, multicast and reserved. IPv4-compatible and translated IPv6 go too. Node checks IPv4-mapped
// addresses (::ffff:a.b.c.d) against the IPv4 rules; publicAddress refuses them all the same.
for (const [net, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) blocked.addSubnet(net, prefix, 'ipv4')
for (const [net, prefix] of [['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23],
  ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]] as const) blocked.addSubnet(net, prefix, 'ipv6')

/** True for an address on the public internet. */
export function publicAddress(address: string) {
  const family = isIP(address)
  return family !== 0 && !/^::ffff:/iu.test(address) && !blocked.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

const maxBytes = 5120
const timeoutMs = 3000
const keptMs = 10 * 60_000
const refusalKeptMs = 60_000
/** Answers and refusals kept at once; the oldest goes first. */
export const keptAtMost = 500
const kept = new Map<string, { until: number; value: ClientMetadata | string }>()
const bidirectional = /[‪-‮⁦-⁩‎‏؜]/u

/** The client ID as an address the fetch may use: HTTPS on 443 with a host name and a path, or undefined. `anyPort` is for the check. */
export function metadataAddress(clientId: string, anyPort = false) {
  if (clientId.length > 300 || !clientId.startsWith('https://')) return undefined
  try {
    const url = new URL(clientId)
    if (url.href !== clientId || url.username || url.password || url.hash || url.search || (url.port && !anyPort) || url.pathname === '/'
      || isIP(url.hostname.replace(/^\[|\]$/gu, ''))) return undefined
    return url
  } catch {
    return undefined
  }
}

/** The server passes only `redirectAddress`; the check also passes which addresses to allow, its own CA and any port. */
type Options = { redirectAddress: (value: unknown) => string | undefined; allow?: (address: string) => boolean; ca?: string | Buffer; anyPort?: boolean }

/** In a worker: no node:https that takes a checked address, so the names are checked first and the worker's own fetch follows. */
async function workerDocument(url: URL) {
  const { fetchPublic } = await import('./worker-fetch')
  const answer = await fetchPublic(url, { accept: 'application/json', 'user-agent': 'LocationQuest-OAuth/1' }, AbortSignal.timeout(timeoutMs), publicAddress)
  if (answer.status !== 200) throw new ClientMetadataRefused(`status ${answer.status}`)  // redirects are not followed
  if (!/^application\/json\b/iu.test(answer.headers.get('content-type') ?? '')) throw new ClientMetadataRefused('not json')
  return (await answer.read(maxBytes)).toString('utf8')
}

function fetchDocument(url: URL, options: Options) {
  if (process.env.LQ_HOST === 'cloudflare') return workerDocument(url)
  const allow = options.allow ?? publicAddress
  return new Promise<string>((done, fail) => {
    const refuse = (why: string) => fail(new ClientMetadataRefused(why))
    const call = request(url, {
      method: 'GET', headers: { accept: 'application/json', 'user-agent': 'LocationQuest-OAuth/1' }, ca: options.ca, timeout: timeoutMs,
      // Every address the name resolves to must be public; the connection uses the first of them, so nothing resolves twice.
      lookup: (host, lookupOptions, answer) => resolve(host, { ...lookupOptions, all: true }, (error, found) => {
        const addresses = (found ?? []) as unknown as LookupAddress[]
        if (error || !addresses.length) return answer(error ?? new Error('no address'), '', 4)
        if (!addresses.every(entry => allow(entry.address))) return answer(new ClientMetadataRefused('private address'), '', 4)
        if ((lookupOptions as { all?: boolean }).all) return (answer as unknown as (e: null, a: LookupAddress[]) => void)(null, [addresses[0]])
        answer(null, addresses[0].address, addresses[0].family)
      }),
    }, response => {
      if (response.statusCode !== 200) {
        response.resume()
        return refuse(`status ${response.statusCode}`)  // redirects are not followed
      }
      if (!/^application\/json\b/iu.test(response.headers['content-type'] ?? '')) {
        response.resume()
        return refuse('not json')
      }
      let text = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => {
        text += chunk
        if (Buffer.byteLength(text) > maxBytes) {
          response.destroy()
          refuse('too large')
        }
      })
      response.on('end', () => done(text))
      response.on('error', () => refuse('read failed'))
    })
    const timer = setTimeout(() => call.destroy(new ClientMetadataRefused('timeout')), timeoutMs)
    call.on('timeout', () => call.destroy(new ClientMetadataRefused('timeout')))
    call.on('error', error => fail(error instanceof ClientMetadataRefused ? error : new ClientMetadataRefused(error.message)))
    call.on('close', () => clearTimeout(timer))
    call.end()
  })
}

/** The document's client: its own address as client_id, a name, exact redirect addresses, and no client secret the server cannot check. */
function readDocument(clientId: string, text: string, redirectAddress: Options['redirectAddress']): ClientMetadata {
  let value: Record<string, unknown>
  try {
    value = JSON.parse(text)
  } catch {
    throw new ClientMetadataRefused('invalid json')
  }
  if (!value || typeof value !== 'object' || value.client_id !== clientId) throw new ClientMetadataRefused('client_id differs')
  const name = typeof value.client_name === 'string' ? value.client_name.trim() : ''
  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/u.test(name) || bidirectional.test(name)) throw new ClientMetadataRefused('client_name')
  const redirects = Array.isArray(value.redirect_uris) ? value.redirect_uris.map(redirectAddress) : []
  if (!redirects.length || redirects.length > 5 || redirects.some(each => !each)) throw new ClientMetadataRefused('redirect_uris')
  // Public clients only. A document that names another method may still list `none` among the ones it can use (ChatGPT's does).
  const methods = Array.isArray(value.token_endpoint_auth_methods_supported) ? value.token_endpoint_auth_methods_supported : []
  if (value.token_endpoint_auth_method !== undefined && value.token_endpoint_auth_method !== 'none' && !methods.includes('none')) {
    throw new ClientMetadataRefused('token_endpoint_auth_method')
  }
  return { clientId, name, redirects: redirects as string[] }
}

/** The client a metadata document describes, fetched or kept. Throws ClientMetadataRefused with the reason. */
export async function clientMetadata(clientId: string, options: Options): Promise<ClientMetadata> {
  const keep = (until: number, value: ClientMetadata | string) => {
    kept.delete(clientId)
    kept.set(clientId, { until, value })
    if (kept.size > keptAtMost) kept.delete(kept.keys().next().value!)
  }
  const now = Date.now(), known = kept.get(clientId)
  if (known && known.until > now) {
    if (typeof known.value === 'string') throw new ClientMetadataRefused(known.value)
    return known.value
  }
  const url = metadataAddress(clientId, options.anyPort)
  try {
    if (!url) throw new ClientMetadataRefused('address')
    const value = readDocument(clientId, await fetchDocument(url, options), options.redirectAddress)
    keep(now + keptMs, value)
    return value
  } catch (error) {
    const why = error instanceof ClientMetadataRefused ? error.message : 'fetch failed'
    keep(now + refusalKeptMs, why)
    throw new ClientMetadataRefused(why)
  }
}
