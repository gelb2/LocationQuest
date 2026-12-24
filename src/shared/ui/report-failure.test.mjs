import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// The bundler finds '../failures' without its extension; Node needs it.
registerHooks({ resolve: (name, context, next) => next(name === '../failures' ? '../failures.ts' : name, context) })

test('기기에 남은 기록의 형식이 달라도 새 오류를 세고 보낸다', async () => {
  const kept = new Map(), sent = []
  globalThis.window = Object.assign(new EventTarget(), { location: { pathname: '/runs/1' } })
  globalThis.document = new EventTarget()
  globalThis.localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
  globalThis.fetch = async (_url, { body }) => { sent.push(...JSON.parse(body).failures); return { status: 200 } }
  process.env.LQ_BUILD = '2026-12-25T01:00'
  const { reportFailure, sendFailures, watchFailures } = await import('./report-failure.ts')
  const kinds = ['camera_denied', 'camera_failed', 'photo_failed', 'screen_failed']
  for (const [index, broken] of ['{"a":1}', 'null', '7', '"글"'].entries()) {
    kept.set('lq-failures', broken)
    const stop = watchFailures()
    reportFailure(kinds[index])
    await sendFailures()
    stop()
  }
  assert.deepEqual(sent, kinds.map(kind => kind + ' runs 2026-12-25T01:00'))
  kept.set('lq-failures', JSON.stringify([5, 'map_failed runs 2026-12-24T01:00']))
  watchFailures()()
  assert.equal(sent.at(-1), 'map_failed runs 2026-12-24T01:00')
  process.exitCode = 0
  setTimeout(() => process.exit(), 50).unref()
})
