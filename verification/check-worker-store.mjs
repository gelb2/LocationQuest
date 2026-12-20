// node verification/worker-bindings.mjs verification/check-worker-store.mjs — the worker's photo store keeps the Blob store's rules:
// an object is written once, the same bytes again are fine, only `replace` overwrites. 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { evidenceStore } from '../src/shared/server/evidence-store.mjs'

const store = evidenceStore(), path = randomUUID(), first = Buffer.from('첫 파일'), other = Buffer.from('다른 파일')
assert.equal(await store.read(path), undefined)
assert.equal(await store.create(path, first, 'image/jpeg'), true)
assert.equal(await store.create(path, first, 'image/jpeg'), true)
assert.equal(await store.create(path, other, 'image/jpeg'), false)
assert.deepEqual(await store.read(path), first)
const raced = randomUUID(), outcomes = await Promise.all([first, other].map(bytes => store.create(raced, bytes, 'image/jpeg')))
assert.deepEqual(outcomes.toSorted(), [false, true])
await store.replace(path, other, 'image/jpeg')
assert.deepEqual(await store.read(path), other)
await store.remove(path)
assert.equal(await store.read(path), undefined)
console.log('워커의 사진 저장소: 한 번만 쓰기, 같은 파일 다시 쓰기, 동시에 쓰기, 바꿔 쓰기, 지우기를 확인했습니다.')
