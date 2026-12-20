// node verification/worker-bindings.mjs <script> — runs a check with the worker's bindings from wrangler's local runtime and
// LQ_HOST=cloudflare, so a server module can be checked without the whole worker.
import { pathToFileURL } from 'node:url'
import { getPlatformProxy } from 'wrangler'

process.env.LQ_HOST = 'cloudflare'
const [script] = process.argv.splice(2, 1)
const { env, dispose } = await getPlatformProxy({ persist: false })
globalThis[Symbol.for('__cloudflare-context__')] = { env }
try {
  await import(pathToFileURL(script).href)
} finally {
  await dispose()
}
