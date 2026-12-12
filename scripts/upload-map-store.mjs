// Puts the built map files of the cities in map-store.json into the Cloudflare R2 bucket, under the same path as the app serves them
// (`game-map/cities/<city>/…`). A file whose name carries its content hash and is already there is passed over. Runs on the coordinator's
// Mac with its Wrangler OAuth sign-in; no token or secret is read here. [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
//   node scripts/upload-map-store.mjs [--dry-run]   (after npm run build:map)
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { parseArgs } from 'node:util'

const root = new URL('..', import.meta.url).pathname
const store = JSON.parse(readFileSync(join(root, 'map-store.json'), 'utf8'))
const { values: options } = parseArgs({ options: { 'dry-run': { type: 'boolean' }, origin: { type: 'string' }, parallel: { type: 'string' } } })
const origin = (options.origin ?? process.env.LQ_MAP_ORIGIN ?? store.origin).replace(/\/$/u, '')
const wrangler = process.env.LQ_WRANGLER ?? join(homedir(), '.local/share/lq-wrangler/node_modules/.bin/wrangler')
const parallel = Math.max(1, Math.min(8, Number(options.parallel ?? 4)))
const built = join(root, 'public')

/** A name with its content hash never changes; lists and manifests keep their names and change in place. */
export const hashed = path => /-[0-9a-f]{12}\.[a-z0-9.]+$/u.test(path)
const types = { '.json': 'application/json', '.bin': 'application/octet-stream', '.webp': 'image/webp', '.ktx': 'image/ktx', '.png': 'image/png' }
/** Content type and encoding as the map reads them: a `.gz` copy is its own file's type, sent gzip-encoded. */
export function headersOf(path) {
  const packed = path.endsWith('.gz'), plain = packed ? path.slice(0, -3) : path
  const type = types[plain.slice(plain.lastIndexOf('.'))] ?? 'application/octet-stream'
  return { type, encoding: packed ? 'gzip' : undefined, cache: hashed(plain) ? 'public, max-age=31536000, immutable' : 'public, max-age=60' }
}

function filesOf(folder) {
  return readdirSync(folder).flatMap(name => {
    const path = join(folder, name)
    return statSync(path).isDirectory() ? filesOf(path) : [path]
  })
}

async function present(key, bytes) {
  try {
    const answer = await fetch(origin + '/' + key, { method: 'HEAD' })
    return answer.status === 200 && Number(answer.headers.get('content-length')) === bytes
  } catch {
    return false
  }
}

/** A server error or a lost connection is tried again; a refusal (4xx) is not. */
export const retryable = message => /\b5\d\d\b|bad gateway|service unavailable|gateway timeout|internal server error|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|fetch failed|network/iu.test(message)
  && !/\b4\d\d\b|unauthori[sz]ed|forbidden|not found/iu.test(message.replace(/\b5\d\d\b.*$/su, ''))
const pause = Number(process.env.LQ_UPLOAD_RETRY_MS ?? 1000)

/** One file, up to four tries with waits of 1, 2 and 4 seconds after a 5xx or a network error (2026-12-13: one 502 stopped a release). */
async function put(key, path) {
  let error = ''
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, pause * 2 ** (attempt - 1)))
    error = await putOnce(key, path)
    if (!error || !retryable(error)) break
  }
  const line = error.split('\n').filter(Boolean).at(-1)?.slice(0, 200) ?? ''
  return error && retryable(error) ? line + ' (4번 시도)' : line
}

function putOnce(key, path) {
  const { type, encoding, cache } = headersOf(path)
  const args = ['r2', 'object', 'put', `${store.bucket}/${key}`, '--file', path, '--content-type', type, '--cache-control', cache, '--remote',
    ...encoding ? ['--content-encoding', encoding] : []]
  // Another Cloudflare token in the shell has no R2 permission: without it Wrangler uses its OAuth sign-in.
  const env = { ...process.env, WRANGLER_HIDE_BANNER: 'true', CLOUDFLARE_ACCOUNT_ID: store.account }
  delete env.CLOUDFLARE_API_TOKEN
  return new Promise(resolve => {
    const child = spawn(wrangler, args, { env, stdio: ['ignore', 'ignore', 'pipe'] })
    let error = ''
    child.stderr.on('data', chunk => { error += chunk })
    child.on('close', code => resolve(code === 0 ? '' : error.trim() || 'exit ' + code))
    child.on('error', failure => resolve(failure.message))
  })
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const files = store.cities.flatMap(city => {
    const folder = join(built, 'game-map/cities', city)
    if (!existsSync(folder)) throw new Error(`${relative(root, folder)}가 없습니다. npm run build:map 뒤에 실행하세요.`)
    return filesOf(folder)
  }).map(path => ({ path, key: relative(built, path).split(sep).join('/'), bytes: statSync(path).size }))
  let sent = 0, kept = 0
  const failed = []
  const queue = [...files]
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      if (hashed(file.key) && await present(file.key, file.bytes)) { kept++; continue }
      const error = options['dry-run'] ? '' : await put(file.key, file.path)
      if (error) failed.push(file.key + ': ' + error)
      else sent++
    }
  }))
  // A few files read back from the public address: a list, a manifest and a hashed layer, by size.
  const checks = options['dry-run'] ? [] : [files.find(file => file.key.endsWith('/tiles/index.json')), files.find(file => file.key.endsWith('/manifest.json')),
    files.find(file => hashed(file.key))].filter(Boolean)
  for (const file of checks) if (!await present(file.key, file.bytes)) failed.push(file.key + ': 올린 뒤 공개 주소에서 같은 크기로 읽히지 않습니다')
  console.log(`지도 저장소 ${store.bucket}: 파일 ${files.length}개 중 올림 ${sent}, 이미 있음 ${kept}, 실패 ${failed.length}${options['dry-run'] ? ' (시험 실행, 올리지 않음)' : ''}, 확인 ${checks.length}개`)
  if (failed.length) {
    console.error(failed.slice(0, 10).join('\n'))
    process.exit(1)
  }
}
