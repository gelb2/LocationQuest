// 정본: [아르고스 문구](../../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { sendCopy } from './copy-request.ts'

const real = globalThis.fetch
afterEach(() => { globalThis.fetch = real })

/** 판본 번호가 맞을 때만 저장하는 서버. */
function server(versions, { history = true } = {}) {
  globalThis.fetch = async (url, init) => {
    const answer = (status, body) => ({ ok: status < 300, status, json: async () => body })
    if (String(url).includes('/history?id=')) return history ? answer(200, { versions: [...versions].reverse() }) : answer(500, { code: 'SERVICE_FAILED' })
    const { id, baseVersion, item } = JSON.parse(init.body)
    if (baseVersion !== versions.length) return answer(409, { code: 'COPY_CHANGED' })
    versions.push({ version: versions.length + 1, item })
    return answer(201, { id, version: versions.length })
  }
  return versions
}

test('저장이 충돌하면 먼저 저장된 판본을 돌려주고, 그 번호로 다시 저장하면 된다', async () => {
  const versions = server([{ version: 1, item: '처음' }, { version: 2, item: '다른 탭이 저장한 글' }])
  const clash = await sendCopy({ id: 'river' }, 'ticker', 1, { item: '내가 쓴 글' })
  assert.equal(clash.newer.version, 2)
  assert.equal(clash.newer.item, '다른 탭이 저장한 글')
  assert.match(clash.message, /적은 글은 그대로/)
  assert.deepEqual(await sendCopy({ id: 'river' }, 'ticker', clash.newer.version, { item: '내가 쓴 글' }), { id: 'river' })
  assert.equal(versions.at(-1).item, '내가 쓴 글')
})

test('먼저 저장된 판본을 읽지 못하면 다시 누르게 하고 번호는 바꾸지 않는다', async () => {
  server([{ version: 1 }, { version: 2 }], { history: false })
  const clash = await sendCopy({ id: 'river' }, 'ticker', 1, {})
  assert.equal(clash.newer, undefined)
  assert.match(clash.message, /다시 누르세요/)
})

test('틀린 칸과 끊긴 연결을 나눠 알린다', async () => {
  globalThis.fetch = async () => ({ ok: false, json: async () => ({ code: 'INVALID_ITEM', errors: ['나라'] }) })
  assert.deepEqual(await sendCopy(null, 'ticker', 0, {}), { errors: ['나라'], message: '빨간 줄에 적은 칸을 고치세요.' })
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.match((await sendCopy(null, 'ticker', 0, {})).message, /확인하지 못했습니다/)
})
