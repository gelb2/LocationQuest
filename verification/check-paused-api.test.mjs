// node --test verification/check-paused-api.test.mjs
// While the game is paused every API behind a paused screen answers 404 before anything else: no sign-in is read, nothing is counted,
// and no model, photo tool, database or storage is called. Each route runs on its real source with every other module replaced by one
// that records a call. 정본: [게임을 멈춘 동안의 API](../WEB-ARCHITECTURE-CANON.md#게임을-멈춘-동안의-api)
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'

const root = new URL('..', import.meta.url), app = new URL('src/app/', root)
const ts = createRequire(root)('typescript')

const closed = new Set([
  'api/session/signup', 'api/session/login', 'api/session/recover', 'api/session/nickname', 'api/session/start', 'api/session/callback',
  'api/programs/join', 'api/programs/[id]/join', 'api/runs/[runId]/quests', 'api/runs/[runId]/race',
  'api/quests/[issueId]', 'api/quests/[issueId]/expire', 'api/quests/[issueId]/skip', 'api/quests/[issueId]/submissions',
  'api/quests/[issueId]/capture-sessions', 'api/quests/[issueId]/capture-sessions/[sessionId]', 'api/quests/[issueId]/capture-sessions/[sessionId]/file',
  'api/rankings', 'api/me/record', 'api/rewards/[awardId]/claim', 'api/chat/answer', 'api/chat/tools', 'api/check',
])
const open = new Set([
  // The map asks both; paused, they answer with the participant's own course and an empty list.
  'api/me/next', 'api/me/places',
  // Connecting an AI app and the personal courses it makes.
  'api/oauth/authorize', 'api/oauth/consent', 'api/oauth/register', 'api/oauth/revoke', 'api/oauth/token', 'mcp', 'mcp/operator',
  '.well-known/oauth-authorization-server', '.well-known/oauth-protected-resource', '.well-known/oauth-protected-resource/mcp',
  '.well-known/oauth-protected-resource/mcp/operator', 'api/me/ai-connections', 'api/me/personal-courses',
  // The participant's own records and leaving.
  'api/me', 'api/me/ai-history', 'api/me/location', 'api/me/name', 'api/me/photos', 'api/evidence/[fileId]/preview', 'api/session/end',
  // Place reports, public places, the maps, failure reports and the health check. The local sign-in exists on a developer's server only.
  'api/place-submissions', 'api/place-submissions/[submissionId]', 'api/places/[placeId]', 'api/map/argos-copy', 'api/map/buildings/[city]/[...file]',
  // The map counts visits and reads the operator's courses and event changes while the game is paused.
  'api/visits', 'api/map/argos-course', 'api/map/sights', 'api/map/tours',
  'api/failures', 'api/health', 'api/local-session', 'api/local-session/end',
])
const routes = readdirSync(app, { recursive: true }).filter(file => /(?:^|\/)route\.ts$/u.test(file)).map(file => file.replace(/\/?route\.ts$/u, ''))

const compile = file => ts.transpileModule(readFileSync(new URL(file, root), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
function run(file, require, env) {
  const exports = {}
  vm.runInNewContext(compile(file), { exports, require, process: { env }, console, crypto, Buffer, URL, Request, Response, Headers })
  return exports
}

/** The route's handlers, and the calls they made into anything but the pause switch and the answer helpers. */
function handlers(route, env) {
  const calls = []
  const spied = name => new Proxy({}, { get: (_, key) => (...args) => {
    calls.push(name + ' ' + String(key))
    throw Object.assign(new Error('called'), { args })
  } })
  const real = { '@/shared/service': run('src/shared/service.ts', undefined, env), '@/shared/http/response': run('src/shared/http/response.ts', undefined, env) }
  const exported = run('src/app/' + route + '/route.ts', name => real[name] ?? spied(name), env)
  return { calls, handlers: Object.entries(exported).filter(([name]) => /^(?:GET|POST|PUT|PATCH|DELETE)$/u.test(name)) }
}
const params = { issueId: crypto.randomUUID(), sessionId: crypto.randomUUID(), runId: crypto.randomUUID(), awardId: crypto.randomUUID(), id: crypto.randomUUID() }
const ask = (method, route) => new Request('https://lq.test/' + route, { method, headers: { origin: 'https://lq.test', 'content-type': 'application/json' },
  ...(method !== 'GET' && { body: '{"turns":[{"role":"user","text":"코스 알려줘"}]}' }) })

test('모든 API가 닫는 목록이나 여는 목록에 한 번 있다', () => {
  const unlisted = routes.filter(route => !route.startsWith('api/admin/') && Number(closed.has(route)) + Number(open.has(route)) !== 1)
  assert.deepEqual(unlisted, [])
  assert.deepEqual([...closed, ...open].filter(route => !routes.includes(route)), [])
})

for (const route of closed) {
  test(`게임을 멈추면 ${route}는 아무것도 부르지 않고 404로 답한다`, async () => {
    const paused = handlers(route, { ANTHROPIC_API_KEY: 'unused-local-fake' })
    assert.ok(paused.handlers.length)
    for (const [method, handler] of paused.handlers) {
      const answer = await handler(ask(method, route), { params: Promise.resolve(params) })
      assert.equal(answer.status, 404)
      assert.deepEqual(await answer.json(), { code: 'NOT_FOUND' })
      assert.deepEqual(paused.calls, [])
    }
  })
}

test('게임을 켜면 닫는 API가 다시 일한다', async () => {
  const log = console.error
  console.error = () => {}
  try {
    for (const route of closed) {
      const { calls, handlers: list } = handlers(route, { LOCATIONQUEST_FULL_GAME: 'on' })
      for (const [method, handler] of list) {
        calls.length = 0
        await handler(ask(method, route), { params: Promise.resolve(params) })
        assert.ok(calls.length, route + ' ' + method)
      }
    }
  } finally {
    console.error = log
  }
})

test('게임을 멈추면 참가자의 사진 미리보기는 작은 그림을 새로 만들지 않는다', async () => {
  for (const [env, operator, small] of [[{}, undefined, false], [{}, { operatorVerified: true, accountId: 'o' }, true], [{ LOCATIONQUEST_FULL_GAME: 'on' }, undefined, true]]) {
    const asked = [], response = run('src/shared/http/response.ts', undefined, env)
    const mocks = { '@/shared/service': run('src/shared/service.ts', undefined, env), '@/shared/http/response': response,
      '@/shared/server/auth': { readOperator: async () => operator, readActor: async () => operator ? undefined : { accountId: 'p' } },
      '@/entities/evidence/web.server': { ownedPreview: async (...args) => { asked.push(args); return Buffer.from('x') } } }
    const { GET } = run('src/app/api/evidence/[fileId]/preview/route.ts', name => mocks[name], env)
    const answer = await GET(new Request('https://lq.test/x?size=small'), { params: Promise.resolve({ fileId: crypto.randomUUID() }) })
    assert.equal(answer.status, 200)
    assert.equal(asked[0][3], small)
  }
})
