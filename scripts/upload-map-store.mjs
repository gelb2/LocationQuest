// Puts the built map files of the cities in map-store.json into the Cloudflare R2 bucket. A file whose name carries its content hash
// goes under the path the app serves (`game-map/cities/<city>/…`) and is passed over when it is already there. The lists and manifests
// (names without a hash) go under an edition of their own, `editions/<edition>/game-map/cities/<city>/…`, and only after every hashed
// file is up and read back: a failed upload leaves no edition, and the edition the running app reads never changes. The last line is
// `LQ_MAP_EDITION=<edition>`; release.sh builds the app with it, so the app switches editions when its deployment does (2026-12-13
// audit C03). Runs on the coordinator's Mac with its Wrangler OAuth sign-in; no token or secret is read here.
// [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
//   node scripts/upload-map-store.mjs [--dry-run]   (after npm run build:map)
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { parseArgs, stripVTControlCharacters } from 'node:util'

const root = new URL('..', import.meta.url).pathname
const store = JSON.parse(readFileSync(join(root, 'map-store.json'), 'utf8'))
const { values: options } = parseArgs({ options: { 'dry-run': { type: 'boolean' }, origin: { type: 'string' }, parallel: { type: 'string' }, built: { type: 'string' } } })
const origin = (options.origin ?? process.env.LQ_MAP_ORIGIN ?? store.origin).replace(/\/$/u, '')
const wrangler = process.env.LQ_WRANGLER ?? join(homedir(), '.local/share/lq-wrangler/node_modules/.bin/wrangler')
const parallel = Number(options.parallel ?? 4)
if (!Number.isInteger(parallel) || parallel < 1 || parallel > 8) throw new Error('--parallel은 1부터 8까지의 정수여야 합니다.')
const built = options.built ?? join(root, 'public')

/** A name with its content hash (`layer-<hash>.json.gz`, `models/<hash>.json.gz`) never changes; lists and manifests keep their names and go under an edition. */
export const hashed = path => /[-/][0-9a-f]{12}\.[a-z0-9.]+$/u.test(path)
/** The edition of a set of lists and manifests: their paths and contents. */
export function editionOf(files) {
  const digest = createHash('sha256')
  for (const file of [...files].sort((a, b) => a.key < b.key ? -1 : 1)) digest.update(file.key + '\0').update(readFileSync(file.path)).update('\0')
  return digest.digest('hex').slice(0, 12)
}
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

/** Whether the public address has the file at its size. The address refuses a burst with 429 (2026-12-23: 32 at once refused, 16 not), so that is asked again. */
async function present(key, bytes) {
  for (let attempt = 0; ; attempt++) {
    let answer
    try { answer = await fetch(origin + '/' + key, { method: 'HEAD' }) } catch { /* asked again below */ }
    if (answer && answer.status !== 429 && answer.status < 500) return answer.status === 200 && Number(answer.headers.get('content-length')) === bytes
    if (attempt === 3) return false
    await new Promise(resolve => setTimeout(resolve, pause * 2 ** attempt))
  }
}

const refused = message => /\b4\d\d\b|unauthori[sz]ed|forbidden|not found|access denied/iu.test(message)
// 나란히 도는 Wrangler 하나가 로그인 정보를 새로 고치는 순간 다른 하나가 빈 값을 읽으면 두 가지 문구 중 하나가 나온다.
const loginUnavailable = message => /not logged in/iu.test(message) && /no credentials were found/iu.test(message) && /non-interactive/iu.test(message)
  || /\[ERROR\]\s*No API token found/iu.test(message)
// 로그인이 새로 고쳐지기 바로 앞의 값을 든 요청 하나가 401을 받는다(2026-12-27: 4,747개 가운데 하나로 배포가 멈췄다).
const loginStale = message => /\[ERROR\]\s*Failed to fetch \S+ - 401: Unauthorized/iu.test(message)
/** A server error or a lost connection is tried again; a refusal (4xx) is not. */
export const retryable = message => /\b5\d\d\b|bad gateway|service unavailable|gateway timeout|internal server error|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|fetch failed|network/iu.test(message)
  && !refused(message)
const pause = Number(process.env.LQ_UPLOAD_RETRY_MS ?? 1000)

/** One file, up to four tries with waits of 1, 2 and 4 seconds after a 5xx or a network error (2026-12-13: one 502 stopped a release). */
async function put(key, path) {
  let error = '', attempts = 0, retriedLogin = false
  while (attempts < 4) {
    if (attempts) await new Promise(resolve => setTimeout(resolve, pause * 2 ** (attempts - 1)))
    attempts++
    const failure = await putOnce(key, path)
    if (!failure) return undefined
    // The timestamp of a Wrangler log can include a 4xx or 5xx number.
    error = stripVTControlCharacters(failure).split(/\r?\n/u).filter(line => !/logs were written to/iu.test(line)).join('\n').trim() || 'Wrangler 실패'
    if (refused(error) && !loginStale(error)) break
    if (loginUnavailable(error) || loginStale(error)) {
      if (retriedLogin) break
      retriedLogin = true
    } else if (/not logged in/iu.test(error) || !retryable(error)) break
  }
  const line = loginUnavailable(error) ? 'Wrangler가 로그인 정보를 읽지 못했습니다.' : error.split('\n')[0].slice(0, 200)
  // Only a server error that outlasted all four tries is worth a later round.
  return { line: attempts > 1 ? line + ' (' + attempts + '번 시도)' : line, later: attempts === 4 && retryable(error) }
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

/** Runs `work` on every item, `lanes` at a time. */
async function each(items, work, lanes = parallel) {
  const queue = [...items]
  await Promise.all(Array.from({ length: lanes }, async () => { for (let item = queue.shift(); item; item = queue.shift()) await work(item) }))
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (!store.cities.length) throw new Error('올릴 도시가 없습니다.')
  const files = store.cities.flatMap(city => {
    const folder = join(built, 'game-map/cities', city)
    if (!existsSync(folder)) throw new Error(`${relative(root, folder)}가 없습니다. npm run build:map 뒤에 실행하세요.`)
    const paths = filesOf(folder)
    const index = join(folder, 'tiles/index.json')
    if (!paths.includes(index) || !statSync(index).size || !paths.some(path => path.startsWith(join(folder, 'tiles') + sep) && hashed(path) && statSync(path).size))
      throw new Error(`${city} 지도에 조각 목록 또는 조각 파일이 없습니다.`)
    // rest/ 묶음은 올리지 않는다. 앞 배포에서 연 페이지는 새 묶음이 없으면 낱개 파일을 받는다(game-map/src/mapped/tile-bundles.js).
    return paths.filter(path => !path.startsWith(join(folder, 'rest') + sep))
  }).map(path => ({ path, key: relative(built, path).split(sep).join('/'), bytes: statSync(path).size }))
  const named = files.filter(file => hashed(file.key)), lists = files.filter(file => !hashed(file.key))
  const edition = editionOf(lists), dry = options['dry-run']
  let sent = 0, kept = 0
  const failed = []
  const stop = what => {
    console.log(`지도 저장소 ${store.bucket}: 파일 ${files.length}개 중 올림 ${sent}, 이미 있음 ${kept}, 실패 ${failed.length}. ${what}`)
    console.error(failed.slice(0, 10).join('\n'))
    process.exit(1)
  }
  /** Sends the files and reads each back. What a longer server error stopped goes once more after half a minute (2026-12-23: one 502 of 16,148 stopped a release). */
  async function send(list, keyOf, readFirst) {
    const again = [], missing = readFirst ? [] : list
    let asked = 0
    if (readFirst) await each(list, async file => {
      if (await present(keyOf(file), file.bytes)) kept++
      else missing.push(file)
      if (++asked % 2000 === 0) console.log(`저장소에 있는지 확인 ${asked}/${list.length}, 없는 파일 ${missing.length}`)
    }, 12)
    if (missing.length) console.log(`파일 ${missing.length}개를 올립니다.`)
    const once = last => async file => {
      const key = keyOf(file)
      const error = dry ? undefined : await put(key, file.path)
      if (!last && error?.later) again.push(file)
      else if (error) failed.push(key + ': ' + error.line)
      else if (!dry && !await present(key, file.bytes)) failed.push(key + ': 올린 뒤 공개 주소에서 같은 크기로 읽히지 않습니다')
      else sent++
    }
    await each(missing, once(false))
    if (!again.length || failed.length) { for (const file of again) failed.push(keyOf(file) + ': 서버 오류'); return }
    console.log(`서버 오류로 남은 파일 ${again.length}개를 다시 올립니다.`)
    await new Promise(resolve => setTimeout(resolve, pause * 30))
    await each(again, once(true))
  }
  // 1. Every hashed file, each read back from the public address by size: one already there is read back by that same request.
  await send(named, file => file.key, true)
  if (failed.length || sent + kept !== named.length) stop('목록·매니페스트는 올리지 않았습니다. 지금 쓰는 지도 판본은 그대로입니다.')
  // 2. The lists and manifests, under their edition, each read back.
  await send(lists, file => `editions/${edition}/${file.key}`, false)
  if (failed.length || sent + kept !== files.length) stop(`판본 ${edition}은 쓰지 않습니다. 지금 쓰는 지도 판본은 그대로입니다.`)
  console.log(`지도 저장소 ${store.bucket}: 파일 ${files.length}개 중 올림 ${sent}, 이미 있음 ${kept}, 실패 0, 판본 ${edition}(목록·매니페스트 ${lists.length}개)${dry ? ' (시험 실행, 올리지 않음)' : ''}`)
  console.log(`LQ_MAP_EDITION=${edition}`)
}
