// node --test verification/check-map-store-upload.test.mjs
// The map store upload through a stand-in Wrangler that writes into a local bucket served over HTTP. Every hashed file goes up and is
// read back before any list or manifest; the lists go under a new edition, so a failed upload leaves the edition the app reads as it
// was (2026-12-13 audit C03). A 502 is tried again, a 403 is not.
// 정본: [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { promisify } from 'node:util'
import { mapStorePath } from '../src/shared/server/map-store/request.ts'

const script = new URL('../scripts/upload-map-store.mjs', import.meta.url).pathname
const { bucket } = JSON.parse(readFileSync(new URL('../map-store.json', import.meta.url), 'utf8'))
const folder = mkdtempSync(join(tmpdir(), 'lq-map-upload-'))
const built = join(folder, 'built'), store = join(folder, 'bucket'), tries = join(folder, 'tries'), wrangler = join(folder, 'wrangler')
const city = join(built, 'game-map/cities/seoul')
let server, origin, one, busy = 0

// `wrangler r2 object put <bucket>/<key> --file <path> …`: FAIL_KEY refuses (403) the keys it matches, FLAKY answers 502 on each key's
// first FLAKY tries, DROP_KEY reports success without storing.
writeFileSync(wrangler, `#!/bin/sh
key=\${4#${bucket}/}; mark=$(echo "$key" | tr '/' '_'); n=$(cat "$TRIES/$mark" 2>/dev/null || echo 0); echo $((n + 1)) > "$TRIES/$mark"
if [ -n "$FAIL_KEY" ] && echo "$key" | grep -qE "$FAIL_KEY"; then echo "✘ [ERROR] 403 Forbidden" >&2; exit 1; fi
if [ -n "$LOGIN_ERROR" ] && [ "$n" -lt "$LOGIN_COUNT" ]; then echo "$LOGIN_ERROR" >&2; exit 1; fi
if [ -n "$FLAKY" ] && [ "$n" -lt "$FLAKY" ]; then echo "502 Bad Gateway" >&2; exit 1; fi
if [ -n "$DROP_KEY" ] && echo "$key" | grep -qE "$DROP_KEY"; then exit 0; fi
mkdir -p "$(dirname "$STORE/$key")" && cp "$6" "$STORE/$key"
`)
chmodSync(wrangler, 0o755)

function put(path, text) {
  mkdirSync(dirname(join(city, path)), { recursive: true })
  writeFileSync(join(city, path), text)
}

function upload(extra = {}, parallel = '2', input = built) {
  rmSync(tries, { recursive: true, force: true })
  mkdirSync(tries)
  return promisify(execFile)('node', [script, '--origin', origin, '--built', input, '--parallel', parallel], {
    encoding: 'utf8', env: { ...process.env, LQ_WRANGLER: wrangler, LQ_UPLOAD_RETRY_MS: '5', STORE: store, TRIES: tries, ...extra },
  }).then(out => ({ code: 0, ...out }), out => ({ code: out.code, stdout: out.stdout, stderr: out.stderr }))
}

const edition = out => out.stdout.match(/^LQ_MAP_EDITION=([0-9a-f]{12})$/mu)?.[1]
const editions = () => existsSync(join(store, 'editions')) ? readdirSync(join(store, 'editions')).sort() : []
const listed = (name, path) => readFileSync(join(store, 'editions', name, 'game-map/cities/seoul', path), 'utf8')
const triesOf = () => readdirSync(tries).map(name => Number(readFileSync(join(tries, name), 'utf8')))

before(async () => {
  mkdirSync(store)
  server = createServer((request, response) => {
    if (busy > 0) { busy--; return response.writeHead(429).end() }
    const file = join(store, decodeURIComponent(new URL(request.url, 'http://x').pathname))
    if (!file.startsWith(store + '/') || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end()
    response.writeHead(200, { 'Content-Length': statSync(file).size }).end(request.method === 'HEAD' ? undefined : readFileSync(file))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
  put('tiles/index.json', '{"tiles":["a"]}')
  put('data/namsan/manifest.json', '{"layers":["a-0123456789ab.bin"]}')
  put('tiles/a-0123456789ab.bin', 'a'.repeat(100))
  put('far/b-0123456789ac.json.gz', 'b'.repeat(50))
})

after(() => {
  server.close()
  rmSync(folder, { recursive: true, force: true })
})

test('C03 · 해시 파일을 모두 올리고 확인한 뒤 목록·매니페스트를 새 판본 경로에 올린다', async () => {
  const first = await upload()
  assert.equal(first.code, 0, first.stderr)
  one = edition(first)
  assert.ok(one, first.stdout)
  assert.deepEqual(editions(), [one])
  assert.equal(listed(one, 'tiles/index.json'), '{"tiles":["a"]}')
  assert.ok(existsSync(join(store, 'game-map/cities/seoul/tiles/a-0123456789ab.bin')))
  // Lists never go to the path the app served before editions.
  assert.ok(!existsSync(join(store, 'game-map/cities/seoul/tiles/index.json')))
  // Again: the hashed files are there and read back, the lists go up again under the same edition.
  const again = await upload()
  assert.equal(edition(again), one)
  assert.ok(again.stdout.includes('올림 2, 이미 있음 2, 실패 0'), again.stdout)
})

test('C03 · 새 해시 파일이 실패하면 목록을 올리지 않고 쓰던 판본이 그대로다', async () => {
  put('tiles/index.json', '{"tiles":["a","c"]}')
  put('tiles/c-0123456789ad.bin', 'c'.repeat(80))
  const refused = await upload({ FAIL_KEY: 'c-0123456789ad' })
  assert.notEqual(refused.code, 0)
  assert.equal(edition(refused), undefined)
  assert.ok(refused.stdout.includes('목록·매니페스트는 올리지 않았습니다') && refused.stderr.includes('403 Forbidden'), refused.stdout + refused.stderr)
  assert.deepEqual(editions(), [one])
  assert.equal(listed(one, 'tiles/index.json'), '{"tiles":["a"]}')
  assert.deepEqual(triesOf(), [1], 'a 403 is not tried again')

  // Wrangler says it stored the file, but the public address does not have it: the lists still do not go up.
  const lost = await upload({ DROP_KEY: 'c-0123456789ad' })
  assert.notEqual(lost.code, 0)
  assert.ok(lost.stderr.includes('같은 크기로 읽히지 않습니다'), lost.stderr)
  assert.deepEqual(editions(), [one])
})

test('C03 · 목록 하나가 실패하면 판본 줄이 없고 쓰던 판본이 그대로다', async () => {
  const refused = await upload({ FAIL_KEY: 'data/namsan/manifest.json' })
  assert.notEqual(refused.code, 0)
  assert.equal(edition(refused), undefined)
  assert.ok(refused.stdout.includes('은 쓰지 않습니다'), refused.stdout)
  // What went up of that edition stays unread: no deployment was built with it.
  assert.equal(listed(one, 'tiles/index.json'), '{"tiles":["a"]}')
})

test('C03 · 502는 다시 시도해 올리고 새 판본을 알린다', async () => {
  const flaky = await upload({ FLAKY: '1' })
  assert.equal(flaky.code, 0, flaky.stderr)
  const two = edition(flaky)
  assert.ok(two && two !== one)
  assert.ok(triesOf().every(count => count === 2), triesOf())
  assert.equal(listed(two, 'tiles/index.json'), '{"tiles":["a","c"]}')
  assert.equal(listed(one, 'tiles/index.json'), '{"tiles":["a"]}')
})

test('네 번 모두 502였던 파일만 잠시 뒤 다시 올리고, 그래도 실패하면 판본을 쓰지 않는다', async () => {
  const late = await upload({ FLAKY: '4' })
  assert.equal(late.code, 0, late.stderr)
  assert.ok(edition(late), late.stdout)
  assert.ok(late.stdout.includes('서버 오류로 남은 파일 2개를 다시 올립니다.'), late.stdout)
  assert.deepEqual(triesOf(), [5, 5])
  const down = await upload({ FLAKY: '99' })
  assert.notEqual(down.code, 0)
  assert.equal(edition(down), undefined)
  assert.ok(down.stderr.includes('502'), down.stderr)
})

test('공개 주소가 잠시 429로 거절하면 다시 물어 이미 있는 파일을 다시 올리지 않는다', async () => {
  busy = 3
  const out = await upload()
  assert.equal(busy, 0)
  assert.equal(out.code, 0, out.stderr)
  assert.ok(out.stdout.includes('이미 있음 3, 실패 0'), out.stdout)
})

test('C03 · 앱은 배포 때 받은 판본의 목록과 공용 해시 파일을 읽는다', () => {
  assert.equal(mapStorePath('/game-map/cities/seoul/tiles/index.json', '0123456789ab'), '/editions/0123456789ab/game-map/cities/seoul/tiles/index.json')
  assert.equal(mapStorePath('/game-map/cities/seoul/tiles/a-0123456789ab.bin', '0123456789ab'), '/game-map/cities/seoul/tiles/a-0123456789ab.bin')
  assert.equal(mapStorePath('/game-map/cities/seoul/tiles/index.json', ''), '/game-map/cities/seoul/tiles/index.json')
})

const nonInteractive = 'Not logged in. Could not authenticate because no credentials were found and the environment is non-interactive.\nLogs were written to wrangler-424.log'

test('로그인 정보를 읽지 못한 파일은 같은 설정으로 한 번 더 올리고 공개 주소를 확인한다', async () => {
  const out = await upload({ LOGIN_ERROR: nonInteractive, LOGIN_COUNT: '1' })
  assert.equal(out.code, 0, out.stderr)
  assert.deepEqual(triesOf(), [2, 2])
  assert.equal(listed(edition(out), 'tiles/index.json'), '{"tiles":["a","c"]}')
})

const stale = '✘ [ERROR] Failed to fetch /accounts/0/r2/buckets/maps/objects/tiles/a.json.gz - 401: Unauthorized;'

test('로그인이 새로 고쳐지는 사이 401을 받은 파일은 한 번 더 올리고, 또 401이면 실패로 적는다', async () => {
  const out = await upload({ LOGIN_ERROR: stale, LOGIN_COUNT: '1' })
  assert.equal(out.code, 0, out.stderr)
  assert.deepEqual(triesOf(), [2, 2])
  const again = await upload({ LOGIN_ERROR: stale, LOGIN_COUNT: '5' })
  assert.notEqual(again.code, 0)
  assert.equal(edition(again), undefined)
  assert.deepEqual(triesOf(), [2, 2])
  assert.match(again.stderr, /401: Unauthorized.*2번 시도/u)
})

test('두 번째 로그인 실패, 권한 거부, 응답 오류를 구분하고 실패 시 판본을 넘기지 않는다', async () => {
  for (const [message, count] of [
    [nonInteractive, 2], ['✘ [ERROR] No API token found.', 2], ['Not logged in', 1], ['no credentials were found', 1],
    [nonInteractive + '\nHTTP 401', 1], ['403 Forbidden\n' + nonInteractive, 1],
    ['502 Bad Gateway\n403 Forbidden', 1], ['HTTP 429\nnetwork request', 1]
  ]) {
    const out = await upload({ LOGIN_ERROR: message, LOGIN_COUNT: '5' })
    assert.notEqual(out.code, 0)
    assert.equal(edition(out), undefined)
    assert.deepEqual(triesOf(), [count, count], message)
    if (count === 2) {
      assert.match(out.stderr, /2번 시도/u)
      assert.doesNotMatch(out.stderr, /wrangler-424/u)
    }
  }
})

test('동시 작업 수가 잘못돼 한 건도 올리지 못한 실행은 판본을 넘기지 않는다', async () => {
  for (const parallel of ['abc', '0', '1.5', '9', '']) {
    const out = await upload({}, parallel)
    assert.notEqual(out.code, 0, parallel)
    assert.equal(edition(out), undefined)
    assert.deepEqual(triesOf(), [])
  }
})

test('비어 있는 도시와 조각 목록 또는 실제 조각이 빠진 도시는 업로드 전에 멈춘다', async () => {
  for (const [name, file] of [['empty', null], ['no-list', 'tiles/a-0123456789ab.bin'], ['no-map', 'tiles/index.json']]) {
    const input = join(folder, name)
    const tiles = join(input, 'game-map/cities/seoul')
    mkdirSync(join(tiles, 'tiles'), { recursive: true })
    if (file) writeFileSync(join(tiles, file), '{}')
    const out = await upload({}, '2', input)
    assert.notEqual(out.code, 0, name)
    assert.equal(edition(out), undefined)
    assert.deepEqual(triesOf(), [])
  }
})
