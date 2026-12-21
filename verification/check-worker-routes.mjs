// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict'

const origin = process.argv[2] ?? 'http://127.0.0.1:8787'
const home = body => body.includes('id="boot-title"')
const map = body => body.includes('id="scene"') && !home(body)
const routes = [
  ['/', home],
  ['/?city=seoul&view=3d&battle=1', map],
  ['/game-map', map],
  ['/account'],
  ['/connect'],
  ['/licenses'],
  ['/api/health', body => Object.values(JSON.parse(body)).every(value => value === true)],
]

console.log('| 주소 | HTTP | 결과 |\n| --- | --- | --- |')
for (const [path, matches] of routes) {
  try {
    const response = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15_000) })
    const body = await response.text()
    assert.equal(response.status, 200, path)
    if (matches) assert.ok(matches(body), `${path}에서 예상한 응답 본문을 받지 못했습니다`)
    console.log(`| \`${path}\` | ${response.status} | 통과 |`)
  } catch (error) {
    console.log(`| \`${path}\` | ${error.actual ?? '—'} | 실패 |`)
    console.error(error.message)
    process.exitCode = 1
  }
}
