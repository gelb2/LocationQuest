// The paused account pages and the existing confirmation controls, without a server, browser or real account.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const compile = path => ts.transpileModule(readFileSync(new URL('../src/' + path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText
const jsx = (type, props) => ({ type, props })

function load(source, modules, globals = {}) {
  const exports = {}
  const require = name => name === 'react/jsx-runtime' ? { jsx, jsxs: jsx, Fragment: 'Fragment' } : modules[name] ?? {}
  vm.runInNewContext(source, { exports, require, ...globals })
  return exports
}

function elements(tree, type) {
  if (Array.isArray(tree)) return tree.flatMap(node => elements(node, type))
  if (!tree?.props) return []
  return [...(tree.type === type ? [tree.props] : []), ...elements(tree.props.children, type)]
}

const date = new Date('2026-12-09T05:00:00Z')
const accountSource = compile('app/account/page.tsx')
const dataSource = compile('app/account/data/page.tsx')
const ownDataSource = compile('features/own-data/web.server.ts')
const photoSource = compile('features/remove-photos/ui/RemovePhotos.tsx')
const historySource = compile('features/quest-mcp/ui/AiHistory.tsx')

function pages({ actor, fullGame = false, photoCount = 13, photos = [], provider = true } = {}) {
  const reads = []
  const modules = {
    '@/shared/server/auth': { readActor: async () => actor },
    '@/shared/service': { fullGame: () => fullGame },
    '@/shared/ui/Link': 'Link',
    '@/shared/ui/quest-time': { formatQuestTime: value => value },
    '@/shared/server/provider': { serviceProvider: () => provider },
    'next/navigation': { redirect: to => { throw new Error(to) } },
    '@/features/own-data': { CloseAccount: 'CloseAccount', LocationSetting: 'LocationSetting' },
    '@/features/quest-mcp': { AiHistory: 'AiHistory' },
    '@/features/remove-photos': { RemovePhotos: 'RemovePhotos' },
    '@/features/own-data/web.server': {
      ownPhotoPageSize: 12,
      ownData: async accountId => {
        reads.push(['data', accountId])
        return { createdAt: date, photos: photoCount, checks: [], agreed: true, answeredAt: date }
      },
      ownPhotos: async (accountId, page) => { reads.push(['photos', accountId, page]); return photos },
    },
    '@/features/quest-mcp/web.server': {
      aiHistory: async accountId => {
        reads.push(['history', accountId])
        return { turns: 1, calls: 2, last: date, recent: [{ at: date.toISOString(), question: '코스 추천' }] }
      },
    },
  }
  return {
    account: load(accountSource, modules).default,
    data: (searchParams = {}) => load(dataSource, modules).default({ searchParams: Promise.resolve(searchParams) }),
    reads,
  }
}

test('로그아웃 상태에서는 AI 연결 안내로 가고 저장된 정보는 읽지 않는다', async () => {
  const { account, data, reads } = pages()
  const view = await account({ searchParams: Promise.resolve({}) })
  assert.ok(elements(view, 'Link').some(link => link.children === '연결하는 방법' && link.href === '/account/ai'))
  await assert.rejects(data({ accountId: 'other' }), { message: '/account' })
  assert.deepEqual(reads, [])
})

test('중지 상태에서는 세션 주인의 AI 기록, 사진별 단추, 일괄 단추를 연다', async () => {
  const photos = [
    { id: 'ready', place: '첫 장소', acceptedAt: date, canPreview: true },
    { id: 'queued', place: '둘째 장소', acceptedAt: date, canPreview: false },
  ]
  const { data, reads } = pages({ actor: { accountId: 'mine' }, photos, photoCount: 14 })
  const view = await data({ photoPage: '900', accountId: 'other' })
  assert.deepEqual(reads, [['data', 'mine'], ['history', 'mine'], ['photos', 'mine', 1]])
  assert.deepEqual(elements(view, 'RemovePhotos').map(props => props.photoId), [undefined, 'ready', 'queued'])
  assert.deepEqual(elements(view, 'a').map(props => props.href), ['/api/evidence/ready/preview'])
  assert.ok(elements(view, 'Link').some(link => link.href === '/account/data#saved-photos'))
  const [history] = elements(view, 'AiHistory')
  assert.equal(history.turns, 1)
  assert.equal(history.calls, 2)
  assert.equal(history.recent[0].question, '코스 추천')
  assert.equal(elements(view, 'LocationSetting')[0].agreed, true)
  assert.equal(elements(view, 'CloseAccount').length, 1)
})

test('첫 페이지에는 다음 사진 링크가 있고 사진이 없으면 사진을 조회하지 않는다', async () => {
  const actor = { accountId: 'mine' }
  const paged = pages({ actor })
  const first = await paged.data({ photoPage: ['1', '2'] })
  assert.deepEqual(paged.reads.at(-1), ['photos', 'mine', 0])
  assert.ok(elements(first, 'Link').some(link => link.href === '/account/data?photoPage=1#saved-photos'))
  const empty = pages({ actor, photoCount: 0, provider: false })
  const view = await empty.data()
  assert.deepEqual(empty.reads, [['data', 'mine'], ['history', 'mine']])
  assert.equal(elements(view, 'AiHistory').length, 1)
  assert.equal(elements(view, 'RemovePhotos').length, 0)
  assert.equal(elements(view, 'LocationSetting').length, 0)
})

test('전체 게임의 저장된 내 정보는 내 기록으로 가는 기존 링크를 쓴다', async () => {
  const { data, reads } = pages({ actor: { accountId: 'mine' }, fullGame: true })
  const view = await data()
  assert.deepEqual(reads, [['data', 'mine']])
  assert.ok(elements(view, 'Link').some(link => link.href === '/account' && link.children === '내 기록에서 미션과 사진 보기'))
  assert.equal(elements(view, 'AiHistory').length + elements(view, 'RemovePhotos').length, 0)
})

test('사진 조회는 본인 계정의 지우지 않은 행에서 표시용 정보 한 페이지를 고른다', async () => {
  const { ownPhotos } = load(ownDataSource, {
    '@/shared/server/postgres': { db: () => ({ query: async (sql, args) => {
      assert.match(sql, /WHERE participant\.account_id = \$1 AND file\.inspection_state <> 'removed'/)
      assert.match(sql, /ORDER BY submission\.accepted_at DESC, file\.file_id DESC\s+LIMIT \$2 OFFSET \$3/)
      assert.doesNotMatch(sql, /object_key|object_version|latitude|longitude|token/i)
      assert.deepEqual(Array.from(args), ['mine', 12, 24])
      return { rows: [] }
    } }) },
  })
  assert.deepEqual(await ownPhotos('mine', 2), [])
})

function controls(source, name, props, response) {
  const requests = [], state = []
  let cursor = 0
  const { [name]: Component } = load(source, {
    react: { useState: initial => {
      const index = cursor++
      if (!(index in state)) state[index] = initial
      return [state[index], next => { state[index] = next }]
    } },
    'next/navigation': { useRouter: () => ({ refresh() {} }) },
    '@/shared/ui/within': { within() {} },
  }, { fetch: async (address, { method }) => {
    requests.push([method, address])
    return { ok: true, json: async () => response(method) }
  } })
  const click = async label => {
    cursor = 0
    const button = elements(Component(props), 'button').find(item => item.children === label)
    assert.ok(button, label)
    await button.onClick()
  }
  return { click, requests }
}

test('AI 기록은 확인 전과 취소 때 삭제하지 않는다', async () => {
  const { click, requests } = controls(historySource, 'AiHistory', { turns: 1, calls: 2, last: null, recent: [] })
  await click('AI 사용 기록 지우기')
  await click('취소')
  assert.deepEqual(requests, [])
  await click('AI 사용 기록 지우기')
  await click('지우기')
  assert.deepEqual(requests, [['DELETE', '/api/me/ai-history']])
})

for (const [photoId, label] of [['one-photo', '이 사진 지우기'], [undefined, '내 사진과 위치 기록 지우기']]) {
  test(label + '는 사진 수를 확인하고 동의한 범위만 지운다', async () => {
    const address = '/api/me/photos' + (photoId ? '?photo=' + photoId : '')
    const count = photoId ? 1 : 2
    const { click, requests } = controls(photoSource, 'RemovePhotos', { photoId },
      method => ({ photos: method === 'GET' ? count : 0, inReview: 0 }))
    await click(label)
    await click('취소')
    assert.deepEqual(requests, [['GET', address]])
    await click(label)
    await click('사진 ' + count + '장 지우기')
    assert.deepEqual(requests, [['GET', address], ['GET', address], ['DELETE', address]])
  })
}
