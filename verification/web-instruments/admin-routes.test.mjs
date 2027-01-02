// Run the operator pages on fixture data without a Next server, database or browser.
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Buffer } from 'node:buffer'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import vm from 'node:vm'
import * as shareCard from '../../src/shared/server/share-card.mjs'

const root = new URL('../../', import.meta.url)
const ts = createRequire(root)('typescript')
const compiled = new Map()
const sourceFile = path => new URL('src/' + path, root)
const read = path => readFileSync(sourceFile(path), 'utf8')
const jsx = (type, props) => ({ type, props })
const account = '00000000-0000-4000-8000-000000000101'
const currentPhoto = '00000000-0000-4000-8000-000000000102'
const aiPhoto = '00000000-0000-4000-8000-000000000103'
const gamePhoto = '00000000-0000-4000-8000-000000000104'
const verified = { accountId: account, operatorVerified: true }
const origin = 'https://lq.test'
const navigation = { redirect: to => { throw new Error(to) }, notFound: () => { throw new Error('404') } }

function load(path, dependencies = {}, env = {}, globals = {}) {
  if (!compiled.has(path)) compiled.set(path, new vm.Script(ts.transpileModule(read(path), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { filename: path }))
  const modules = {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'next/navigation': navigation,
    '@/shared/ui/Link': 'Link',
    'server-only': {},
    ...dependencies,
  }
  const exports = {}
  const require = name => {
    assert.ok(Object.hasOwn(modules, name), path + ' needs a fixture for ' + name)
    return modules[name]
  }
  compiled.get(path).runInNewContext({ exports, require, Buffer, URL, URLSearchParams, Headers, Request, Response, console, process: { env }, ...globals })
  return exports
}

function elements(node, type) {
  if (Array.isArray(node)) return Array.from(node).flatMap(child => elements(child, type))
  if (!node?.props) return []
  return [...(node.type === type ? [node.props] : []), ...elements(node.props.children, type)]
}

const links = node => ['Link', 'a', 'ButtonLink'].flatMap(type => elements(node, type).map(props => props.href))
const parameters = (params = {}, searchParams = {}) => ({ params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) })
const auth = (roles, operator = verified) => ({
  readOperator: async () => operator,
  readOperatorRoles: async id => { assert.equal(id, account); return roles },
  hasRole: async (id, role) => { assert.equal(id, account); return roles.includes(role) },
})
const roleLabels = load('shared/operator-roles.ts')
const response = load('shared/http/response.ts')
const courseEditor = load('shared/course-editor.ts')

function editingTab(path, replies, version = 7) {
  const slots = [], requests = []
  let cursor = 0, refreshing = 0
  const react = {
    useState(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = initial
      return [slots[index], value => { slots[index] = value }]
    },
    useRef(initial) {
      const index = cursor++
      return slots[index] ??= { current: initial }
    },
    useTransition: () => [false, work => work()],
  }
  const { useCourseSave } = load('shared/ui/course-save.ts', {
    react, 'next/navigation': { useRouter: () => ({ refresh: () => { refreshing++ } }) },
    '@/shared/course-editor': courseEditor,
  }, {}, {
    AbortSignal,
    fetch: async (url, init) => {
      requests.push({ url, ...init })
      const reply = replies.shift()
      assert.ok(reply, '요청에 합성 응답이 필요합니다.')
      return typeof reply === 'function' ? reply() : reply
    },
  })
  return {
    requests,
    access(nextVersion = version) { cursor = 0; return useCourseSave(path, 'synthetic-owner', nextVersion) },
    refreshes: () => refreshing,
  }
}

test('세 편집기는 만료와 확인 실패에 입력을 잠그고 같은 판본을 확인한 뒤 직접 저장한다', async () => {
  const draft = { label: '저장 전 합성 입력' }
  for (const path of ['/api/admin/sights', '/api/admin/tours', '/api/admin/argos-course']) {
    const tab = editingTab(path, [
      response.json({ code: 'AUTH_REQUIRED' }, 401), response.json({ code: 'TEMPORARY_ERROR' }, 503),
      response.json({ revision: 7, list: [] }),
      response.json({ revision: 7 }), response.json({ revision: 8 }, 201),
    ])
    await tab.access().save(draft)
    assert.equal(tab.access().lock.kind, 'login')
    await tab.access().save(draft)
    assert.equal(tab.requests.length, 1)

    await tab.access().confirm()
    assert.equal(tab.access().lock.kind, 'check')
    await tab.access().confirm()
    assert.equal(tab.access().lock.kind, 'check')
    await tab.access().confirm()
    assert.equal(tab.access().lock, null)
    assert.equal(tab.refreshes(), 0)
    assert.equal(tab.requests.length, 4)
    for (const request of tab.requests.slice(1)) {
      assert.equal(request.url, path)
      assert.equal(request.method, 'GET')
      assert.equal(request.body, undefined)
      assert.equal(request.headers.get(courseEditor.courseCheckHeader), '1')
      assert.equal(request.headers.get(courseEditor.courseOwnerHeader), 'synthetic-owner')
      assert.equal(request.cache, 'no-store')
    }
    await tab.access(11).save(draft)
    assert.deepEqual(JSON.parse(tab.requests[4].body), { ...draft, baseRevision: 7 })
    assert.equal(tab.requests[4].method, 'POST')
    assert.equal(tab.access().baseRevision, 8)
    assert.equal(tab.refreshes(), 1)
  }
})

test('이전 판본 읽기의 만료, 권한 철회, 저장 결과를 놓친 뒤 충돌을 처리한다', async () => {
  const draft = { label: '합성 편집' }
  const tab = editingTab('/api/admin/tours', [
    response.json({ code: 'OPERATOR_AUTH_REQUIRED' }, 403),
    response.json({ code: 'SUPER_ADMIN_REQUIRED' }, 403),
    response.json({ revision: 7 }),
    () => { throw new TypeError('합성 연결 종료') },
    response.json({ revision: 8 }),
    response.json({ code: 'COURSE_EDITOR_OWNER_CHANGED' }, 403),
  ])
  await tab.access().readVersion(3)
  assert.equal(tab.access().lock.kind, 'login')
  assert.equal(tab.requests[0].url, '/api/admin/tours?revision=3')
  assert.equal(tab.requests[0].headers.get(courseEditor.courseOwnerHeader), 'synthetic-owner')
  await tab.access().confirm()
  assert.equal(tab.access().lock.kind, 'role')
  await tab.access().confirm()
  await tab.access().save(draft)
  assert.equal(tab.access().lock.kind, 'check')
  await tab.access().confirm()
  assert.equal(tab.access().lock.kind, 'conflict')
  assert.equal(tab.access().lock.revision, 8)
  await tab.access().save(draft)
  assert.equal(tab.requests.length, 5)
  assert.equal(tab.refreshes(), 0)
  await tab.access().confirm()
  assert.equal(tab.access().lock.kind, 'discarded')
  await tab.access().confirm()
  assert.equal(tab.requests.length, 6)
})

test('잠긴 편집 탭은 값을 숨기고 다른 계정이면 입력을 내린다', () => {
  const { CourseEditorAccess } = load('shared/ui/CourseEditorAccess.tsx', {
    react: { useEffect: () => {}, useRef: () => ({ current: null }) },
  })
  const editor = jsx('input', { value: '합성 편집' })
  const pane = lock => CourseEditorAccess({ access: { lock, baseRevision: 7, busy: false }, href: '/admin/sights', children: editor })
  const locked = pane({ kind: 'login' })
  assert.equal(elements(locked, 'div').some(props => props.hidden), true)
  assert.equal(elements(locked, 'input')[0].value, '합성 편집')
  const [login] = elements(locked, 'a')
  assert.equal(login.href, '/admin/login')
  assert.equal(login.target, '_blank')
  assert.equal(login.rel, 'noopener noreferrer')
  const conflict = pane({ kind: 'conflict', revision: 8 })
  assert.equal(elements(conflict, 'a')[0].href, '/admin/sights')
  assert.equal(elements(conflict, 'fieldset')[0].disabled, true)
  assert.equal(elements(pane({ kind: 'discarded' }), 'input').length, 0)
})

test('세 관리자 API는 계정과 현재 권한을 확인한 뒤 판본을 읽거나 저장 본문을 처리한다', async () => {
  let actor = verified, allowed = true, reads = 0, bodyReads = 0, writes = 0, current = 0
  const other = { ...verified, accountId: '00000000-0000-4000-8000-000000000102' }
  const map = load('shared/server/map-course/index.ts', {
    'node:crypto': { createHash, createHmac, timingSafeEqual },
    '@/shared/course-editor': courseEditor, '@/shared/http/response': response,
    '../auth': {
      requireWriteOrigin: request => { if (request.headers.get('origin') !== origin) throw new response.HttpError(403, 'ORIGIN_DENIED') },
      requireOperatorActor: async () => {
        if (!actor) throw new response.HttpError(401, 'AUTH_REQUIRED')
        return actor
      },
      hasRole: async (id, role) => id === actor?.accountId && role === 'super_admin' && allowed,
    },
    '../evidence-store.mjs': {},
    '../postgres': { db: () => ({ query: async () => { reads++; return { rows: [{ revision: current }] } } }) },
  }, { LOCATIONQUEST_OFFER_KEY: 'synthetic-course-test-key' })
  const paths = [
    ['sights', 'sights', 'manage-seoul-sights', 'sightsPage', 'saveSights'],
    ['tours', 'tours', 'manage-seoul-tours', 'toursPage', 'saveTours'],
    ['argos-course', 'argos', 'manage-argos-course', 'argosCoursePage', 'saveArgosCourse'],
  ]
  const check = { [courseEditor.courseCheckHeader]: '1' }
  for (const [path, course, feature, page, save] of paths) {
    const route = load(`app/api/admin/${path}/route.ts`, {
      '@/shared/course-editor': courseEditor, '@/shared/http/response': response, '@/shared/server/map-course': map,
      '@/shared/http/json-body.server': { parseJsonBody: async request => { bodyReads++; return request.json() } },
      [`@/features/${feature}/web.server`]: {
        [page]: async () => ({ revision: current, list: [] }),
        [course + 'Version']: async revision => ({ revision: Number(revision), list: [] }),
        [save]: async (author, body) => {
          assert.equal(author, actor.accountId)
          if (body.baseRevision !== current) throw new response.HttpError(409, 'COURSE_CHANGED')
          writes++
          return { revision: ++current }
        },
      },
    })
    const url = origin + '/api/admin/' + path
    const owner = { [courseEditor.courseOwnerHeader]: map.courseEditorOwner(course, verified.accountId) }
    const get = (headers = {}) => route.GET(new Request(url, { headers }))
    const post = (headers, body) => route.POST(new Request(url, { method: 'POST', headers: { Origin: origin, ...headers }, body }))
    const draft = JSON.stringify({ baseRevision: current, list: ['합성 입력'] })
    const before = { reads, bodyReads, writes }
    actor = undefined
    assert.equal((await get({ ...check, ...owner })).status, 401)
    assert.equal((await post(owner, draft)).status, 401)
    actor = other
    assert.equal((await get({ ...check, ...owner })).status, 403)
    assert.equal((await post(owner, '{')).status, 403)
    actor = verified
    allowed = false
    assert.equal((await get({ ...check, ...owner })).status, 403)
    assert.equal((await post(owner, '{')).status, 403)
    allowed = true
    assert.equal((await get(check)).status, 400)
    assert.equal((await post({ ...owner, Origin: 'https://other.invalid' }, '{')).status, 403)
    assert.deepEqual({ reads, bodyReads, writes }, before)

    const confirmed = await get({ ...check, ...owner })
    assert.equal(confirmed.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await confirmed.json(), { revision: current })
    assert.deepEqual(await (await get()).json(), { revision: current, list: [] })
    if (course !== 'argos') {
      const history = await route.GET(new Request(url + '?revision=1', { headers: owner }))
      assert.deepEqual(await history.json(), { revision: 1, list: [] })
    }
    actor = other
    const swapped = await post(owner, '{')
    assert.equal(swapped.status, 403)
    assert.deepEqual(await swapped.json(), { code: 'COURSE_EDITOR_OWNER_CHANGED' })
    assert.equal(bodyReads, before.bodyReads)

    actor = verified
    assert.equal((await post(owner, draft)).status, 201)
    assert.equal((await post(owner, draft)).status, 409)
    assert.equal((await post({}, JSON.stringify({ baseRevision: current }))).status, 201)
    assert.equal(writes, before.writes + 2)
  }
})

function layout(roles, requestHeaders = new Headers(), authentication = auth(roles)) {
  return load('app/admin/(dash)/layout.tsx', {
    'next/headers': { headers: async () => requestHeaders },
    './AdminShell': { AdminShell: 'AdminShell' },
    '@/shared/operator-roles': roleLabels,
    '@/shared/server/auth': authentication,
  }).default
}

function login(authentication) {
  return load('app/admin/login/page.tsx', {
    '@/features/operator-accounts': { OperatorLoginForm: 'OperatorLoginForm' },
    '@/shared/server/auth': authentication,
  }).default
}

function forwarded(path) {
  const { proxy } = load('proxy.ts', {
    'node:crypto': { randomBytes },
    'next/server': { NextResponse: { next: options => Object.assign(new Response(), { forwarded: options?.request?.headers }) } },
    '@/shared/server/host.mjs': { onCloudflare: false },
    '@/shared/server/map-entry.mjs': { mapEntry: () => false },
    '@/shared/server/map-store/request': {},
    '@/shared/server/share-card.mjs': shareCard,
    '@/shared/server/web-session/origin': { webOrigin: () => origin },
    '@/shared/service': load('shared/service.ts'),
  })
  return proxy({ method: 'GET', nextUrl: new URL(path, origin),
    headers: new Headers({ 'x-operator-page': '/admin/fake', 'x-operator-return': '/admin/fake?discard=1' }) }).forwarded
}

test('요청한 경로와 검색 조건을 로그인 뒤 되살리고 접속 기록용 값은 경로만 전달한다', async () => {
  const asked = '/admin/connect?redirect_uri=https://tool.invalid/callback&scope=cms%3Adraft&tag=one&tag=two&_rsc=transport'
  const headers = forwarded(asked)
  assert.equal(headers.get('x-operator-page'), '/admin/connect')
  const expected = '/admin/connect?redirect_uri=https%3A%2F%2Ftool.invalid%2Fcallback&scope=cms%3Adraft&tag=one&tag=two'
  assert.equal(headers.get('x-operator-return'), expected)
  const signedOut = { readOperator: async () => undefined }
  await assert.rejects(layout([], headers, signedOut)({}), { message: '/admin/login?next=' + encodeURIComponent(expected) })
  const page = await login(signedOut)(parameters({}, { next: expected }))
  assert.equal(elements(page, 'OperatorLoginForm')[0].next, expected)
  await assert.rejects(login(auth([]))(parameters({}, { next: expected })), { message: expected })
  for (const path of ['/api/admin/audit', '/not-rendered']) {
    assert.equal(forwarded(path).has('x-operator-page'), false)
    assert.equal(forwarded(path).has('x-operator-return'), false)
  }
})

test('장소 메뉴는 장소 관리자에게 새 문서로 열리고 현재 화면을 표시한다', async () => {
  const { SidebarNav } = load('app/admin/(dash)/SidebarNav.tsx', {
    'next/navigation': { usePathname: () => '/admin/places/checks/none' },
  })
  const frame = await layout(['place_admin'])({})
  const menu = SidebarNav({ groups: frame.props.groups })
  const here = elements(menu, 'a').find(props => props['aria-current'] === 'page')
  assert.equal(here.href, '/admin/places/checks')
  assert.ok(elements(menu, 'a').some(props => props.href === '/admin/places'))
  assert.ok(!elements(menu, 'Link').some(props => props.href.startsWith('/admin/places')))
  const editor = SidebarNav({ groups: (await layout(['quest_editor'])({})).props.groups })
  assert.ok(!links(editor).some(href => href.startsWith('/admin/places')))
})

test('변경 기록의 폐기 초안은 글로 남고 기존 코스와 문구의 대상으로 이동한다', async () => {
  const contract = await import(sourceFile('shared/argos-copy/contract.mjs'))
  const talk = await import(sourceFile('shared/argos-copy/talk.mjs'))
  const { copyKindOf } = load('features/manage-argos-copy/web.server.ts', {
    'node:crypto': {},
    '@/shared/argos-copy/contract.mjs': contract,
    '@/shared/argos-copy/talk.mjs': talk,
    '@/shared/argos-copy/defaults.mjs': [{ id: 'demo' }],
    '@/shared/argos-copy/talk-defaults.mjs': [{ id: 'talk.example' }],
    '@/shared/argos-copy/own-places.mjs': {},
    '@/shared/argos-course/own.mjs': {},
    '@/shared/http/response': response,
    '@/shared/server/auth': {},
    '@/shared/server/evidence-store.mjs': {},
    '@/shared/server/map-course': {},
    '@/shared/server/postgres': {},
  })
  const rows = [
    { kind: 'archive', targetId: 'removed-draft', subject: '폐기한 초안' },
    { kind: 'publish', targetId: 'saved-draft', subject: '게시한 초안' },
    { kind: 'course', targetId: null, subject: '예전 코스' },
    { kind: 'copy', targetId: 'c-old-entry', subject: '티커' },
    { kind: 'copy', targetId: 'talk.example', subject: '기본 말풍선' },
    { kind: 'copy', targetId: 't-new-entry', subject: '새 말풍선' },
    { kind: 'place', targetId: 'one-place', subject: '장소' },
  ].map((row, cursor) => ({ ...row, cursor, occurredAt: '2026-12-29T00:00:00Z' }))
  const page = roles => load('app/admin/(dash)/audit/page.tsx', {
    '@/shared/server/auth': auth(roles),
    '@/shared/operator-roles': roleLabels,
    '@/shared/http/response': response,
    '@/features/manage-places': { featureStatusLabel: {} },
    '@/features/manage-argos-copy/web.server': { copyKindOf },
    '@/features/operator-audit/web.server': { auditKinds: { all: '전체' }, readAuditFilter: () => ({}), readAudit: async () => ({ rows }) },
  }).default(parameters())
  const view = await page(['super_admin', 'quest_editor', 'place_admin'])
  assert.ok(elements(view, 'p').some(props => props.children === '폐기한 초안'))
  assert.deepEqual(links(view), ['/admin/quests/saved-draft', '/admin/quests', '/admin/argos-copy?find=c-old-entry',
    '/admin/argos-copy/talk?find=talk.example', '/admin/argos-copy/talk?find=t-new-entry', '/admin/places/one-place'])
  assert.ok(links(await page(['super_admin'])).every(path => path.startsWith('/admin/argos-copy')))
})

test('사진 카드와 다음 사진, 목록 복귀가 AI 필터를 유지한다', async () => {
  const { PhotoBoard } = load('features/review-evidence/ui/PhotoBoard.tsx', {
    react: { useState: initial => [initial, () => {}] },
    'next/navigation': { useRouter: () => ({}) },
    './decision': {},
  })
  assert.ok(links(PhotoBoard({ photos: [{ id: currentPhoto }], ai: true })).includes('/admin/submissions/' + currentPhoto + '?from=ai'))

  const queried = []
  const actual = load('features/review-evidence/server/review-submission.ts', {
    '@/shared/http/response': response,
    '@/shared/server/postgres': { db: () => ({ query: async (_query, args) => {
      if (args[0] === currentPhoto) {
        assert.deepEqual(Array.from(args), [currentPhoto, account])
        return { rows: [{ state: 'in_review', version: 2, distance: null, fileId: 'sample', inspection: 'ready', via: 'mcp', history: [] }] }
      }
      const [reviewer, ai] = args
      assert.equal(reviewer, account)
      assert.equal(typeof ai, 'boolean')
      queried.push(ai)
      return { rows: [{ id: currentPhoto }, { id: ai ? aiPhoto : gamePhoto }] }
    } }) },
  })
  const detail = load('app/admin/(dash)/submissions/[id]/page.tsx', {
    '@/shared/server/auth': auth(['quest_reviewer']),
    '@/shared/http/response': response,
    '@/features/manage-operations': {},
    '@/shared/ui/ButtonLink': { ButtonLink: 'ButtonLink' },
    '@/features/review-evidence': { ReviewForm: 'ReviewForm', photoOrigin: () => 'AI 앱' },
    '@/features/review-evidence/web.server': actual,
  }).default
  const ai = await detail(parameters({ id: currentPhoto }, { from: 'ai' }))
  assert.equal(elements(ai, 'ReviewForm')[0].next, '/admin/submissions/' + aiPhoto + '?from=ai')
  assert.ok(links(ai).includes('/admin/submissions?from=ai'))
  const all = await detail(parameters({ id: currentPhoto }))
  assert.equal(elements(all, 'ReviewForm')[0].next, '/admin/submissions/' + gamePhoto)
  assert.ok(links(all).includes('/admin/submissions'))
  assert.deepEqual(queried, [true, false])
})

test('지난 판정에서 사진을 보고 돌아와도 장소 검색과 대기 목록의 AI 필터가 남는다', async () => {
  const signedIn = { '@/shared/server/auth': auth(['quest_reviewer']) }
  const queue = load('app/admin/(dash)/submissions/page.tsx', {
    ...signedIn,
    '@/entities/quest/server/photo-board': { pendingPhotos: async () => [] },
    '@/features/review-evidence': {},
    '@/shared/ui/quest-time': {},
  }).default
  const historyLink = links(await queue(parameters({}, { from: 'ai' }))).find(href => href.startsWith('/admin/submissions/decided'))
  const search = new URL(historyLink, origin).searchParams
  assert.equal(search.get('from'), 'ai')
  const place = '광화문 & 서울'
  search.set('place', place)
  const photo = { id: currentPhoto, place, decision: 'approved', reviewedAt: new Date('2026-12-29T00:00:00Z') }
  const history = load('app/admin/(dash)/submissions/decided/page.tsx', {
    ...signedIn,
    '@/entities/quest/server/photo-board': { decidedPhotos: async value => { assert.equal(value, place); return [photo] }, reviewLoad: async () => [] },
    '@/features/review-evidence': { decisions: { approved: '승인' } },
    '@/shared/ui/quest-time': { formatQuestTime: value => value },
  }).default
  const list = await history(parameters({}, Object.fromEntries(search)))
  const finder = elements(list, 'input')
  assert.equal(finder.find(input => input.name === 'place').defaultValue, place)
  assert.equal(finder.find(input => input.name === 'from').value, 'ai')

  const detailLink = links(list).find(href => href.startsWith('/admin/submissions/' + currentPhoto))
  const detailQuery = Object.fromEntries(new URL(detailLink, origin).searchParams)
  const detail = load('app/admin/(dash)/submissions/[id]/page.tsx', {
    ...signedIn,
    '@/shared/http/response': response,
    '@/features/manage-operations': {},
    '@/shared/ui/ButtonLink': {},
    '@/features/review-evidence': {},
    '@/features/review-evidence/web.server': {
      reviewState: async () => ({ state: 'approved', via: 'game', distance: null, history: [] }),
      reviewQueue: async (_reviewer, ai) => { assert.equal(ai, true); return [] },
    },
  }).default
  const details = await detail(parameters({ id: currentPhoto }, detailQuery))
  const back = elements(details, 'Link').find(link => link.children === '지난 판정 목록')
  const returned = new URL(back.href, origin)
  assert.equal(returned.pathname, '/admin/submissions/decided')
  assert.deepEqual(Object.fromEntries(returned.searchParams), { from: 'ai', place })
  const restored = await history(parameters({}, Object.fromEntries(returned.searchParams)))
  assert.ok(links(restored).includes('/admin/submissions?from=ai'))
})

test('문구 번호로 이동하면 삭제된 티커와 말풍선도 목록에서 찾는다', async () => {
  const contract = await import(sourceFile('shared/argos-copy/contract.mjs'))
  const talk = await import(sourceFile('shared/argos-copy/talk.mjs'))
  const board = load('features/manage-argos-copy/ui/CopyBoard.tsx', {
    react: {},
    '@/shared/argos-copy/contract.mjs': contract,
    '@/shared/ui/kept-input': {},
    './copy-request': {},
  })
  for (const [name, deletedId] of [['ArgosCopyHome', 'c-test'], ['ArgosTalkHome', 't-test']]) {
    const { [name]: view } = load('features/manage-argos-copy/ui/' + name + '.tsx', {
      react: { useState: initial => [initial, () => {}] },
      'next/link': 'Link',
      '@/shared/argos-copy/contract.mjs': contract,
      '@/shared/argos-copy/talk.mjs': talk,
      '@/shared/argos-copy/own-places.mjs': { knowPlaces() {} },
      './CopyBoard': { ...board, CopyBoard: 'CopyBoard' },
      './Picker': { Picker: 'Picker' },
    })
    const removed = { id: deletedId, item: { deleted: true, enabled: false, blocks: [], text: {} } }
    const kept = { id: 'visible', item: { deleted: false, enabled: true, blocks: [], text: {} } }
    const data = { items: [removed, kept], places: [] }
    const selected = elements(view({ data, find: deletedId }), 'CopyBoard')[0]
    assert.equal(JSON.parse(selected.search).state, 'deleted')
    assert.deepEqual(Array.from(selected.found, row => row.id), [deletedId])
    const usual = elements(view({ data }), 'CopyBoard')[0]
    assert.deepEqual(Array.from(usual.found, row => row.id), [kept.id])
  }
})

test('AI 사용 기록은 사진 심사자 역할에 맞춰 링크를 보이고 운영 계정과 회원을 구분한다', async () => {
  const page = (roles, operator) => load('app/admin/(dash)/ai-usage/page.tsx', {
    '@/shared/server/auth': auth(roles),
    '@/features/operator-ai-usage': {
      aiUsageRoles: ['super_admin'], aiUsageDays: [7, 30, 90],
      aiToolName: tool => tool, aiOutcomeLabel: {}, aiViaLabel: {},
    },
    '@/features/operator-ai-usage/web.server': { aiUsage: async () => ({
      figures: { turns: 0, conversations: 0, calls: 1 },
      members: [{ accountId: account, operator }], tools: [], turns: [], calls: [],
      acts: [{ at: new Date('2026-12-29T00:00:00Z'), accountId: account, tool: 'submit_photo', arguments: {} }],
    }) },
  }).default(parameters({}, { member: account }))
  await assert.rejects(page(['quest_reviewer'], false), { message: '404' })
  const admin = links(await page(['super_admin'], true))
  assert.ok(admin.includes('/admin/accounts?account=' + account))
  assert.ok(!admin.includes('/admin/members/' + account))
  assert.ok(!admin.includes('/admin/submissions?from=ai'))
  const reviewer = links(await page(['super_admin', 'quest_reviewer'], false))
  assert.ok(reviewer.includes('/admin/members/' + account))
  assert.ok(reviewer.includes('/admin/submissions?from=ai'))
})

const shownText = node => Array.isArray(node) ? Array.from(node, shownText).join('')
  : node?.props ? shownText(node.props.children) : ['string', 'number'].includes(typeof node) ? String(node) : ''
const plain = value => JSON.parse(JSON.stringify(value))

function aiRecorder() {
  const writes = []
  const usage = load('features/quest-mcp/server/ai-usage.ts', {
    'node:async_hooks': { AsyncLocalStorage },
    '@/shared/server/postgres': { db: () => ({ query: async (sql, values) => { writes.push({ sql, values }); return { rows: [] } } }) },
  })
  return { usage, writes, async kept(args) {
    await usage.recordAiToolCall(account, 'find_places', args, { outcome: 'refused', code: 'INVALID_PARAMS' }, 'synthetic-app')
    return JSON.parse(writes.at(-1).values[5])
  } }
}

test('AI 도구 호출 기록은 위치를 가리키는 키를 표기와 깊이에 관계없이 버린다', async () => {
  const { kept } = aiRecorder(), spot = { latitude: 37.123456, longitude: 127.654321, city: '합성시' }
  const keys = ['openai/userLocation', 'userLocation', 'user_location', 'userlocation', 'USER-LOCATION', 'LoCaTiOn', 'locations', 'location',
    'geo', 'geoPoint', 'geolocation', 'geohash', 'gps', 'GPS', 'GPSLocation', 'gpsAccuracy', 'lat', 'LAT', 'lng', 'lon', 'long', 'latitude', 'longitude',
    'lat1', 'geo.lat', 'userLat', 'userlat', 'user_lng', 'startLat', 'latLng', 'latlng', 'LatLon', 'loc', 'userLoc', 'coord', 'coords', 'coordinates',
    'userLong', 'user_long', 'userlong', 'startLong', 'originLong', 'to_long', 'longlat', 'destlat', 'centerlat',
    'position', 'currentPosition', 'accuracy', 'accuracy_m', 'accuracyM', 'altitude', '위치', '현재위도', 'ＬＡＴ']
  for (const key of keys) {
    assert.deepEqual(await kept({ city: 'seoul', [key]: spot }), { city: 'seoul' }, key)
    assert.deepEqual(await kept({ city: 'seoul', [key]: 37.123456 }), { city: 'seoul' }, key)
    assert.deepEqual(await kept({ stops: [{ placeId: 'p', [key]: [37.123456, 127.654321] }], image: { mimeType: 'image/png', [key]: '37.123456' } }),
      { stops: [{ placeId: 'p' }], image: { mimeType: 'image/png' } }, key)
  }
})

test('AI 도구 호출 기록은 도구 인자와 위치가 아닌 키를 남기고 비밀값과 사진을 가린다', async () => {
  const { kept } = aiRecorder()
  const args = { courseId: account, maxMinutes: 60, areaCode: 'seoul-jongno', kind: '공원', city: 'seoul', name: '합성 코스', region: '서울', level: '쉬움',
    untimed: true, theme: '역사', stops: [{ placeId: 'p', featureId: 'f' }], file: { download_url: 'https://lq.test/a', file_id: 'a' } }
  assert.deepEqual(await kept(args), args)
  const near = { 'openai/locale': 'ko', userLocale: 'ko', template: 'a', translate: true, platform: 'ios', latest: 1, latency: 2, longText: 'b', long_text: 'b', belong: 'b', along: 'b', colony: 'b', colon: 'c', place: 'd' }
  assert.deepEqual(await kept(near), near)
  assert.deepEqual(await kept({ plan: 'signed', image: { data: 'abcd', mimeType: 'image/png' } }),
    { plan: '(가림)', image: { data: '(파일 4자)', mimeType: 'image/png' } })
  const large = Object.fromEntries(Array.from({ length: 15 }, (_, index) => ['k' + index, '가'.repeat(200)]))
  assert.deepEqual(await kept({ userLocation: 1, ...large }), { cut: true, keys: Object.keys(large) })
})

test('웹 채팅 카드의 인자에서도 위치 키를 버린다', async () => {
  const { usage, writes } = aiRecorder()
  await usage.keepChatTurn(currentPhoto, account, 'synthetic', '합성 질문', async () => ({ text: '합성 답',
    cards: [{ tool: 'find_places', arguments: { city: 'seoul', 'openai/userLocation': { latitude: 37.123456 }, stops: [{ gps: 1, placeId: 'p' }] } }] }))
  assert.deepEqual(JSON.parse(writes[0].values[6]), [{ tool: 'find_places', arguments: { city: 'seoul', stops: [{ placeId: 'p' }] } }])
})

const aiUsageContract = load('features/operator-ai-usage/contract.ts')
const aiUsagePage = (operatorAuth, aiUsage) => load('app/admin/(dash)/ai-usage/page.tsx', {
  '@/shared/server/auth': operatorAuth, '@/features/operator-ai-usage': aiUsageContract, '@/features/operator-ai-usage/web.server': { aiUsage },
}).default

test('AI 사용 기록은 확인된 최고관리자에게만 열리고 거절할 때 기록을 조회하지 않는다', async () => {
  let reads = 0
  const aiUsage = async () => { reads++; throw new Error('조회') }
  const others = Object.keys(roleLabels.operatorRoleLabel).filter(role => role !== 'super_admin')
  assert.ok(others.length > 0)
  for (const [roles, operator] of [[['super_admin'], null], [['super_admin'], { ...verified, operatorVerified: false }], [[], verified],
    ...others.map(role => [[role], verified]), [others, verified]]) {
    await assert.rejects(aiUsagePage(auth(roles, operator), aiUsage)(parameters()), { message: '404' }, roles.join())
  }
  assert.equal(reads, 0)
  await assert.rejects(aiUsagePage(auth(['super_admin']), aiUsage)(parameters()), { message: '조회' })
  assert.equal(reads, 1)
})

test('AI 사용 기록은 기간과 회원을 검사해 조회하고 저장된 인자를 위치 없이 보인다', async () => {
  const { kept } = aiRecorder(), at = new Date('2026-12-29T00:00:00Z'), queries = []
  const args = await kept({ city: 'seoul', 'openai/userLocation': { latitude: 37.123456, longitude: 127.654321 }, stops: [{ gps: [37.123456], placeId: 'p' }] })
  const call = { at, accountId: account, nickname: '합성 회원', via: 'mcp', tool: 'submit_photo', app: '합성 앱', arguments: args, outcome: 'refused', code: 'INVALID_PARAMS' }
  const { aiUsage } = load('features/operator-ai-usage/web.server.ts', { '@/shared/server/postgres': { db: () => ({ query: async (sql, values) => {
    queries.push({ sql, values: plain(values) })
    if (sql.includes('"anonymousTurns"')) return { rows: [{ turns: 1, conversations: 1, calls: 1, members: 1, anonymousTurns: 0 }] }
    if (sql.includes('FROM ai_chat_turns turn')) return { rows: [{ at, accountId: account, nickname: '합성 회원', engine: 'synthetic', question: '합성 질문', answer: '합성 답',
      conversationId: currentPhoto, tools: [], cards: [{ tool: 'find_places', arguments: args }], guard: null }] }
    return { rows: sql.includes('tool_call.arguments') ? [call] : [] }
  } }) } })
  const open = async search => {
    queries.length = 0
    return shownText(await aiUsagePage(auth(['super_admin']), aiUsage)(parameters({}, search)))
  }
  for (const [search, values] of [[{}, [30]], [{ days: '7' }, [7]], [{ days: '90' }, [90]], [{ days: '365' }, [30]], [{ member: "x' OR true" }, [30]],
    [{ days: '7', member: account.toUpperCase() }, [7, account]]]) {
    const shown = await open(search)
    assert.equal(queries.length, values.length === 2 ? 6 : 5)
    for (const query of queries) {
      assert.deepEqual(query.values, values)
      assert.equal(query.sql.includes('account_id = $2'), values.length === 2)
    }
    assert.ok(shown.includes('{"city":"seoul","stops":[{"placeId":"p"}]}'))
    assert.ok(shown.includes('거절 INVALID_PARAMS'))
    assert.doesNotMatch(shown, /37\.123456|127\.654321|userLocation|gps/u)
  }
})
