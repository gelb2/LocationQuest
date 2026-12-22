// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { packWorkerMap } from '../scripts/pack-deploy.mjs'

const name = 'structures-0123456789ab.json'
const content = Buffer.from(JSON.stringify(['abcdef'.repeat(400)]))
const compressed = gzipSync(content)
function build(t) {
  const project = mkdtempSync(join(tmpdir(), 'lq-worker-layers-'))
  t.after(() => rmSync(project, { recursive: true, force: true }))
  const source = join(project, 'game-map', 'public')
  const worker = join(project, '.open-next', 'assets', 'game-map')
  function add(folder, bytes, gzip) {
    mkdirSync(folder, { recursive: true })
    const file = join(folder, name)
    writeFileSync(file, bytes)
    if (gzip) writeFileSync(file + '.gz', gzip)
    return file
  }
  const original = add(join(source, 'tiles', '0_0'), content, Buffer.from('pre-existing copy'))
  const first = add(join(worker, 'tiles', '0_0'), content, compressed)
  const small = add(join(worker, 'data', 'region'), '[]', gzipSync('[]'))
  const ring = join(worker, 'rings', 'region')
  mkdirSync(ring, { recursive: true })
  return { project, original, first, small, add, ring }
}

test('워커 사본에서 작은 압축본과 일치한 JSON만 빼고 원본과 기존 파일을 보존한다', t => {
  const { project, original, first, small, ring } = build(t)
  const previous = join(ring, name + '.gz')
  writeFileSync(previous, compressed)
  assert.deepEqual(packWorkerMap(project), { files: 1, plain: content.length, packed: compressed.length })
  assert.equal(existsSync(first), false)
  assert.deepEqual(readFileSync(first + '.gz'), compressed)
  assert.deepEqual(readFileSync(previous), compressed)
  assert.equal(readFileSync(small, 'utf8'), '[]')
  assert.deepEqual(readFileSync(original), content)
  assert.equal(readFileSync(original + '.gz', 'utf8'), 'pre-existing copy')
})
for (const [reason, archive] of [['누락', undefined], ['손상', content], ['내용 불일치', gzipSync('other')]]) {
  test('뒤쪽 파일 ' + reason + ' 시 먼저 검사한 조각도 보존한다', t => {
    const { project, first, original, add, ring } = build(t)
    const bad = add(ring, content, archive)
    assert.throws(() => packWorkerMap(project))
    for (const file of [first, original, bad]) assert.deepEqual(readFileSync(file), content)
  })
}
test('워커 폴더가 원본을 가리킬 때 작업을 거부한다', t => {
  const { project, original } = build(t)
  const map = join(project, '.open-next', 'assets', 'game-map')
  rmSync(map, { recursive: true })
  symlinkSync(join(project, 'game-map', 'public'), map)
  assert.throws(() => packWorkerMap(project), /다른 경로/)
  assert.deepEqual(readFileSync(original), content)
})
