// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const origin = process.argv[2] ?? 'http://127.0.0.1:8787'
const store = JSON.parse(await readFile(new URL('../map-store.json', import.meta.url), 'utf8'))
// 지도 화면도 로딩 막을 <template> 안에 담고 있다. 화면에 그려지는 부분만 본다.
const drawn = body => body.replace(/<template[\s\S]*?<\/template>/gu, '')
const home = body => drawn(body).includes('id="boot-title"')
const map = body => body.includes('id="scene"') && !home(body)
const entries = [
  ['/', home],
  ['/game-map/home.html', home],
  ['/game-map/explore.html', map],
  ['/game-map/battle.html', map],
  ['/game-map', map],
  ['/game-mode', body => body.includes('id="gl"')],
  ['/?operation=1', map],
  ['/?region=seoul', map],
  ['/?city=seoul', map],
  ['/?city=seoul&view=3d&battle=1', map],
]
const routes = [
  ...entries,
  ['/account'],
  ['/connect'],
  ['/licenses'],
  ['/api/health', body => Object.values(JSON.parse(body)).every(value => value === true)],
]

console.log('| 메서드 | 주소 | HTTP | 결과 |\n| --- | --- | --- | --- |')
for (const [method, cases] of [['GET', routes], ['HEAD', entries]]) for (const [path, matches] of cases) {
  let status = '—'
  try {
    const response = await fetch(new URL(path, origin), { method, redirect: 'manual', signal: AbortSignal.timeout(15_000) })
    status = response.status
    const body = await response.text()
    assert.equal(status, 200, path)
    if (path === '/' || path.startsWith('/?') || path.startsWith('/game-map/')) {
      assert.match(response.headers.get('content-type') ?? '', /^text\/html\b/u)
      assert.match(response.headers.get('cache-control') ?? '', /\bno-store\b/u)
      assert.match(response.headers.get('content-security-policy') ?? '', /(?:^|; )worker-src 'self'(?:;|$)/u)
    }
    if (method === 'HEAD') assert.equal(body, '')
    else if (matches) assert.ok(matches(body), `${path}에서 예상한 응답 본문을 받지 못했습니다`)
    console.log(`| ${method} | \`${path}\` | ${status} | 통과 |`)
  } catch (error) {
    console.log(`| ${method} | \`${path}\` | ${status} | 실패 |`)
    console.error(error.message)
    process.exitCode = 1
  }
}

// 이름에 해시가 든 파일은 기기에 남기고, 이름이 그대로인 목록은 열 때마다 묻는다.
{
  const page = await (await fetch(new URL('/?city=seoul&view=3d', origin))).text()
  const script = /<script type="module"[^>]*src="([^"]+)"/u.exec(page)?.[1]
  assert.ok(script, '지도 모듈 주소를 찾지 못했습니다')
  for (const [path, expected] of [[script, /\bimmutable\b/u], ['/game-map/battle-prefetch.json', /^public, no-cache$/u]]) {
    const response = await fetch(new URL(path, origin), { method: 'HEAD' })
    assert.equal(response.status, 200, path)
    assert.match(response.headers.get('cache-control') ?? '', expected, path)
  }
}

if (store.enabled) for (const city of store.cities) {
  const path = `/game-map/cities/${city}/tiles/index.json`
  const url = new URL(path, origin)
  const plain = await fetch(url, { method: 'HEAD' })
  assert.equal(plain.status, 200, path)
  // 색인이 정적 파일로 나가면 클라우드플레어는 ETag만 준다. 지도 저장소가 내주면 고친 시각도 함께 준다.
  const etag = plain.headers.get('etag'), modified = plain.headers.get('last-modified')
  assert.ok(etag, `${path} 판별 값 누락`)
  for (const [name, value] of [['If-None-Match', etag], ['If-Modified-Since', modified]].filter(([, value]) => value)) {
    for (const method of ['GET', 'HEAD']) {
      const result = await fetch(url, { method, headers: { [name]: value } })
      try {
        assert.equal(result.status, 304, `${method} ${path} ${name} ${result.status}`)
        assert.equal(await result.text(), '')
        console.log(`| ${method} (${name}) | \`${path}\` | 304 | 통과 |`)
      } finally { if (!result.bodyUsed) await result.body?.cancel() }
    }
  }
  const changed = await fetch(url, { method: 'HEAD', headers: { 'If-None-Match': '"other-edition"' } })
  assert.equal(changed.status, 200, path)
  assert.equal(changed.headers.get('etag'), etag)
  assert.equal(await changed.text(), '')
}
