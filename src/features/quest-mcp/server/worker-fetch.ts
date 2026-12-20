// 정본: [클라이언트 ID 메타데이터 문서](../../../../USER-LLM-CANON.md#클라이언트-id-메타데이터-문서)
// An outside address fetched from a worker. A worker cannot open a connection to an address it has checked with the host's certificate,
// so the order differs from client-metadata.ts: every address of the name is asked for and must be public, then the worker fetches the
// name. What the second look-up finds cannot reach a private network: a worker runs outside any, its fetch goes to the public internet
// only (`global_fetch_strictly_public` in wrangler.jsonc, this site's own names included), and Cloudflare refuses private addresses.
import 'server-only'
import { promises as dns } from 'node:dns'

async function addressesOf(host: string) {
  const none = (error: NodeJS.ErrnoException): string[] => {
    if (['ENODATA', 'ENOTFOUND'].includes(error.code ?? '')) return []
    throw error
  }
  return (await Promise.all([dns.resolve4(host).catch(none), dns.resolve6(host).catch(none)])).flat()
}

/** GET without following redirects, when every address of the name is one `allowed` (client-metadata.ts publicAddress) takes. `read` refuses a body over `maxBytes` before keeping it. */
export async function fetchPublic(url: URL, headers: Record<string, string>, signal: AbortSignal, allowed: (address: string) => boolean) {
  const addresses = await addressesOf(url.hostname)
  if (!addresses.length) throw new Error('no address')
  if (!addresses.every(allowed)) throw new Error('private address')
  const response = await fetch(url, { headers, redirect: 'manual', signal })
  return {
    status: response.status, headers: response.headers,
    async read(maxBytes: number) {
      const parts: Uint8Array[] = []
      let size = 0
      for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += part.length
        if (size > maxBytes) throw new Error('too large')
        parts.push(part)
      }
      return Buffer.concat(parts, size)
    },
  }
}
