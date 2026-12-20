// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
// An image address an AI app gives for submit_photo (ChatGPT's file download address, or an https address). The server fetches it, so
// the fetch must not reach this network: as the client metadata fetch, HTTPS on 443 to a host name whose every address is public,
// checked on the address the connection uses. Up to two redirects, each checked the same way; 4 MB and 10 seconds at most for the whole
// fetch, redirects included, and 10 seconds of silence on one connection.
import 'server-only'
import { lookup as resolve, type LookupAddress } from 'node:dns'
import { request } from 'node:https'
import { isIP } from 'node:net'
import { publicAddress } from './client-metadata'

export class ImageFetchRefused extends Error {}

const timeoutMs = 10_000

function addressOf(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || (url.port && url.port !== '443') || url.username || url.password || isIP(url.hostname.replace(/^\[|\]$/gu, ''))) return undefined
    return url
  } catch {
    return undefined
  }
}

/** In a worker, as client-metadata.ts. */
async function workerOnce(url: URL, maxBytes: number, deadline: number): Promise<{ bytes?: Buffer; redirect?: string }> {
  const { fetchPublic } = await import('./worker-fetch')
  try {
    const answer = await fetchPublic(url, { accept: 'image/*', 'user-agent': 'LocationQuest-Photo/1' }, AbortSignal.timeout(Math.max(0, deadline - Date.now())), publicAddress)
    const location = answer.headers.get('location')
    if (answer.status >= 300 && answer.status < 400 && location) {
      const redirect = URL.parse(location, url)?.href
      if (!redirect) throw new Error('redirect address')
      return { redirect }
    }
    if (answer.status !== 200) throw new Error(`status ${answer.status}`)
    if (!/^(?:image\/|application\/octet-stream\b)/iu.test(answer.headers.get('content-type') ?? '')) throw new Error('not an image')
    return { bytes: await answer.read(maxBytes) }
  } catch (error) {
    throw new ImageFetchRefused((error as Error).name === 'TimeoutError' ? 'timeout' : (error as Error).message)
  }
}

function once(url: URL, maxBytes: number, deadline: number) {
  if (process.env.LQ_HOST === 'cloudflare') return workerOnce(url, maxBytes, deadline)
  return new Promise<{ bytes?: Buffer; redirect?: string }>((done, fail) => {
    const refuse = (why: string) => fail(new ImageFetchRefused(why))
    const call = request(url, {
      method: 'GET', headers: { accept: 'image/*', 'user-agent': 'LocationQuest-Photo/1' }, timeout: timeoutMs,
      lookup: (host, options, answer) => resolve(host, { ...options, all: true }, (error, found) => {
        const addresses = (found ?? []) as unknown as LookupAddress[]
        if (error || !addresses.length) return answer(error ?? new Error('no address'), '', 4)
        if (!addresses.every(entry => publicAddress(entry.address))) return answer(new ImageFetchRefused('private address'), '', 4)
        if ((options as { all?: boolean }).all) return (answer as unknown as (e: null, a: LookupAddress[]) => void)(null, [addresses[0]])
        answer(null, addresses[0].address, addresses[0].family)
      }),
    }, response => {
      const status = response.statusCode ?? 0
      if (status >= 300 && status < 400 && response.headers.location) {
        response.resume()
        // A Location that is no address refuses here: thrown in this callback it escaped the promise (2026-12-13 audit C04).
        let redirect: string
        try {
          redirect = new URL(response.headers.location, url).href
        } catch {
          refuse('redirect address')
          return call.destroy()
        }
        return done({ redirect })
      }
      if (status !== 200) {
        response.resume()
        return refuse(`status ${status}`)
      }
      if (!/^image\//iu.test(response.headers['content-type'] ?? '') && !/^application\/octet-stream\b/iu.test(response.headers['content-type'] ?? '')) {
        response.resume()
        return refuse('not an image')
      }
      const parts: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > maxBytes) {
          response.destroy()
          refuse('too large')
        } else parts.push(chunk)
      })
      response.on('end', () => done({ bytes: Buffer.concat(parts, size) }))
      response.on('error', () => refuse('read failed'))
    })
    const timer = setTimeout(() => call.destroy(new ImageFetchRefused('timeout')), Math.max(0, deadline - Date.now()))
    call.on('timeout', () => call.destroy(new ImageFetchRefused('timeout')))
    call.on('error', error => fail(error instanceof ImageFetchRefused ? error : new ImageFetchRefused(error.message)))
    call.on('close', () => clearTimeout(timer))
    call.end()
  })
}

/** The image at an https address, or ImageFetchRefused with the reason. */
export async function fetchPublicImage(value: string, maxBytes: number) {
  let next: string | undefined = value
  const deadline = Date.now() + timeoutMs
  for (let hop = 0; hop < 3 && next; hop++) {
    const url = addressOf(next)
    if (!url) throw new ImageFetchRefused('address')
    if (Date.now() >= deadline) throw new ImageFetchRefused('timeout')
    const { bytes, redirect } = await once(url, maxBytes, deadline)
    if (bytes) return bytes
    next = redirect
  }
  throw new ImageFetchRefused('too many redirects')
}
