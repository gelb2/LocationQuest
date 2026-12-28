// node --test cloudflare/visits.test.mjs — 워커와 Durable Object를 이 컴퓨터에서 띄워 방문 신호를 센다. Next.js 앱 자리에는 부른 횟수만 세는 대역을 둔다.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const origin = 'https://locationquest.example'
const app = `let calls = 0
export default { async fetch(request, env) {
  calls++
  const { pathname, searchParams } = new URL(request.url)
  const counter = env.APP.get(env.APP.idFromName('visits'))
  if (pathname === '/summary') return Response.json(await counter.visitSummary(Number(searchParams.get('days'))))
  if (pathname === '/limited') { await counter.visitLimited('password'); return new Response('ok') }
  return Response.json({ calls })
} }`

test('워커가 방문 신호를 앱을 부르지 않고 세고 앱은 합계만 읽는다', async t => {
  const { outputFiles: [bundle] } = await build({
    entryPoints: [new URL('worker.mjs', import.meta.url).pathname], bundle: true, format: 'esm', write: false, external: ['cloudflare:workers', 'node:*'],
    plugins: [{ name: 'app', setup(on) {
      on.onResolve({ filter: /\.open-next\// }, ({ path }) => ({ path, namespace: 'app' }))
      on.onLoad({ filter: /worker\.js$/, namespace: 'app' }, () => ({ contents: app }))
      on.onLoad({ filter: /site\.json$/, namespace: 'app' }, () => ({ contents: '{"everyPage":{"X-Content-Type-Options":"nosniff"},"storedCities":[]}', loader: 'json' }))
    } }],
  })
  const { compatibility_date: compatibilityDate } = JSON.parse((await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).replace(/^\s*\/\/.*$/gmu, ''))
  const worker = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.text, compatibilityDate, compatibilityFlags: ['nodejs_compat'],
    durableObjects: { APP: { className: 'AppServer', useSQLite: true } } }))
  t.after(() => worker.dispose())
  const send = (body, headers = {}) => worker.dispatchFetch(origin + '/api/visits', { method: 'POST', body: JSON.stringify(body),
    headers: { origin, 'user-agent': 'Mozilla/5.0 Safari', 'cf-connecting-ip': '203.0.113.9', ...headers } })
  const read = async path => (await worker.dispatchFetch(origin + path)).json()
  const signal = { id: '00000000-0000-4000-8000-000000000001', step: 'open', device: 'phone', source: 'search' }

  assert.deepEqual(await read('/count'), { calls: 1 })
  const answer = await send(signal)
  assert.deepEqual([answer.status, await answer.text(), answer.headers.get('x-content-type-options')], [204, '', 'nosniff'])
  assert.match(answer.headers.get('cache-control'), /no-store/)
  await send({ ...signal, step: 'battle' })
  await send({ ...signal, id: '00000000-0000-4000-8000-000000000002' }, { 'user-agent': 'Googlebot/2.1' })
  assert.equal((await send(signal, { origin: 'https://outside.example' })).status, 403)
  assert.equal((await send({ ...signal, step: 'x' })).status, 400)
  assert.equal((await worker.dispatchFetch(origin + '/api/visits')).status, 405)
  assert.deepEqual(await read('/count'), { calls: 2 }, '신호는 앱을 부르지 않는다')
  await (await worker.dispatchFetch(origin + '/limited')).text()
  const counts = await read('/summary?days=7'), today = counts.days.at(-1)
  assert.deepEqual([today.opens, today.browsers, today.players, today.battle, today.explore], [1, 1, 1, 1, 0])
  assert.deepEqual([counts.active, counts.browsers, counts.autos], [{ month: 1, week: 1, day: 1 }, 1, { driver: 0, name: 1 }])
  assert.deepEqual(counts.sources, [{ key: 'search', opens: 1 }])
  assert.deepEqual(counts.limited, [{ action: 'password', slots: 1 }])
  assert.doesNotMatch(JSON.stringify(counts), /203\.0\.113|Mozilla|00000000-0000/)

  const snapshot = { ...signal, page: signal.id.replace(/1$/, '5'), auto: false, day: today.day, step: 'explore',
    explore: 1, battle: 0, view2d: 2, view3d: 1, armory: 0, seconds: 10, frames: 100, ms: 2000, slow: 12 }
  for (let n = 0; n < 2; n++) assert.equal((await send(snapshot)).status, 204)
  assert.equal((await send({ ...snapshot, sourceUrl: origin })).status, 400)
  const next = await read('/summary?days=30')
  assert.deepEqual([next.active.day, next.modes.explore.day, next.modes.battle.day], [1, 1, 1])
  assert.equal(next.days.at(-1).opens, 2)
  assert.deepEqual(next.usage.actions[0], { key: 'view2d', times: 2, entries: 1, browsers: 1 })
  assert.doesNotMatch(JSON.stringify(next), /203\.0\.113|Mozilla|00000000-0000|[a-f0-9]{32}/)

  for (let n = 0; n < 600; n++) if ((await send({ ...signal, id: signal.id.replace(/1$/, '3') })).status === 429) { assert.ok(n > 500); return }
  assert.fail('한 통신망의 상한에 닿지 않았습니다')
})
