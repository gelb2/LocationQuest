// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict'

const origin = process.argv[2] ?? 'http://127.0.0.1:8787'
const home = body => body.includes('id="boot-title"')
const map = body => body.includes('id="scene"') && !home(body)
const entries = [
  ['/', home],
  ['/game-map/home.html', home],
  ['/?operation=1', map],
  ['/?region=seoul', map],
  ['/?city=seoul', map],
  ['/?city=seoul&view=3d&battle=1', map],
]
const routes = [
  ...entries,
  ['/game-map', map],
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
    if (path === '/' || path.startsWith('/?')) {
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
