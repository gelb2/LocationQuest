// node --test cloudflare/standalone.test.mjs — 워커를 이 컴퓨터에서 띄워 atlas·breach 단독 도메인의 경로 격리를 확인한다.
// 정적 파일은 표시만 든 화면이고 run_worker_first 는 wrangler.jsonc 의 것이다. Next.js 앱 자리에는 부른 주소를 적는 대역을 둔다.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const atlas = 'https://atlas.sass.studio', breach = 'https://breach.sass.studio'
const mains = ['https://locationquest.rainmaker8492.workers.dev', 'http://localhost']
const alone = [atlas, breach, atlas + '.']

const app = `export default { async fetch(request) {
  const { pathname } = new URL(request.url)
  const status = pathname === '/admin' ? 307 : 200
  return new Response('app ' + pathname, { status, headers: { 'x-app': '1', ...(status === 307 ? { location: '/login' } : {}) } })
} }`

const head = '<meta name="description" content="원본"><link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png" vite-ignore><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">'
const page = name => `<!doctype html><title>LocationQuest</title>${head}<body>${name}</body>`
/** 저장소의 진짜 아이콘과 카드를 워커의 정적 파일로 둔다. */
const pictures = ['favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icons/atlas/favicon.ico', 'icons/atlas/apple-touch-icon.png', 'icons/atlas/icon-192.png',
  'icons/atlas/manifest.webmanifest', 'icons/breach/manifest.webmanifest',
  ...['main', 'atlas', 'breach'].flatMap(mode => ['en', 'ko', 'ja', 'de'].map(tongue => `share/cards/${mode}-${tongue}.png`))]
const original = name => readFile(new URL('../public/' + name, import.meta.url))
const assets = {
  'game-map/index.html': page('map'), 'game-map/home.html': page('home'), 'game-map/explore.html': page('explore'),
  'game-map/battle.html': page('battle'), 'game-mode/index.html': page('game-mode'),
  'game-mode/audio/sfx/shot.ogg': 'sound', 'manifest.webmanifest': '{}',
}

const closed = [
  '/admin', '/admin/', '/admin/ai-usage', '/admin?next=%2F', '/%61dmin', '/Admin', '//admin', '/admin.rsc', '/admin%2Fai-usage', '/%E0%A4%A',
  '/login', '/signup', '/account', '/access', '/connect', '/mcp', '/account/delete',
  '/api/admin', '/api/admin/session', '/api/session', '/api/local-session', '/api/oauth/token', '/.well-known/oauth-authorization-server',
]
const gameMode = ['/game-mode', '/game-mode/', '/game-mode/index.html', '/game-mode/%69ndex.html', '/game-mode//index.html', '/Game-Mode']
const mapScreens = ['/', '/game-map', '/game-map/index.html', '/game-map/home.html', '/game-map/explore.html']
const battleQueries = ['battle=1', 'battle=0', 'battle', '%62attle=1', 'operation=1']

test('단독 도메인은 백오피스와 반대 모드를 닫고 다른 도메인은 그대로다', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'lq-standalone-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  for (const [name, body] of Object.entries(assets)) {
    await mkdir(dirname(join(folder, name)), { recursive: true })
    await writeFile(join(folder, name), body)
  }
  for (const name of pictures) {
    await mkdir(dirname(join(folder, name)), { recursive: true })
    await writeFile(join(folder, name), await original(name))
  }
  const { outputFiles: [bundle] } = await build({
    entryPoints: [new URL('worker.mjs', import.meta.url).pathname], bundle: true, format: 'esm', write: false, external: ['cloudflare:workers', 'node:*'],
    plugins: [{ name: 'app', setup(on) {
      on.onResolve({ filter: /\.open-next\// }, ({ path }) => ({ path, namespace: 'app' }))
      on.onLoad({ filter: /worker\.js$/, namespace: 'app' }, () => ({ contents: app }))
      on.onLoad({ filter: /site\.json$/, namespace: 'app' }, () => ({ contents: '{"everyPage":{"X-Content-Type-Options":"nosniff"},"storedCities":[]}', loader: 'json' }))
    } }],
  })
  const config = JSON.parse((await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')).replace(/^\s*\/\/.*$/gmu, ''))
  const start = async bindings => {
    const worker = new Miniflare(convertV4MiniflareOptions({
      modules: true, script: bundle.text, compatibilityDate: config.compatibility_date, compatibilityFlags: ['nodejs_compat'], bindings,
      durableObjects: { APP: { className: 'AppServer', useSQLite: true } },
      assets: { directory: folder, binding: 'ASSETS', run_worker_first: config.assets.run_worker_first, routerConfig: { has_user_worker: true },
        assetConfig: { html_handling: config.assets.html_handling, not_found_handling: config.assets.not_found_handling } },
    }))
    t.after(() => worker.dispose())
    return async (address, method = 'GET', headers = {}, body) => {
      const answer = await worker.dispatchFetch(address, { method, headers, body, redirect: 'manual' })
      const bytes = Buffer.from(await answer.arrayBuffer())
      return { status: answer.status, headers: answer.headers, body: bytes.toString(), bytes }
    }
  }
  const get = await start({})
  const location = answer => answer.headers.get('location')

  /** A file or a worker answer. Encoded and doubled names may first be sent to the plain name. */
  const follow = async address => {
    let answer = await get(address)
    for (let hop = 0; answer.status === 307 && !answer.headers.has('x-app') && hop < 3; hop++) {
      address = new URL(location(answer), address).href
      answer = await get(address)
    }
    return answer
  }

  await t.test('백오피스·로그인 경로는 404이고 앱을 부르지 않는다', async () => {
    for (const host of alone) for (const path of closed) for (const method of ['GET', 'HEAD', 'POST']) {
      const answer = await get(host + path, method), at = `${method} ${host}${path}`
      assert.equal(answer.status, 404, at)
      assert.equal(location(answer), null, at)
      assert.match(answer.headers.get('cache-control'), /no-store/, at)
      assert.equal(answer.headers.get('x-app'), null, at)
      assert.equal(answer.body, '', at)
    }
  })

  await t.test('게임 모드는 단독 도메인에서 404, 본 도메인에서 화면이다', async () => {
    for (const host of [atlas, breach]) for (const path of gameMode) {
      const answer = await follow(host + path)
      assert.equal(answer.status, 404, host + path)
      assert.doesNotMatch(answer.body, /game-mode<\/body>/, host + path)
    }
    for (const host of mains) for (const path of ['/game-mode', '/game-mode/index.html']) {
      const answer = await get(host + path)
      assert.deepEqual([answer.status, answer.body.includes('game-mode</body>')], [200, true], host + path)
    }
    for (const host of [...mains, atlas, breach]) assert.equal((await get(host + '/game-mode/audio/sfx/shot.ogg')).status, 200, host)
  })

  await t.test('atlas는 전투 화면과 전투 질의를 첫 화면으로 돌린다', async () => {
    const paths = ['/game-map/battle.html', '/game-map/%62attle.html',
      ...mapScreens.flatMap(path => battleQueries.map(query => `${path}?city=seoul&view=3d&${query}`))]
    for (const path of paths) {
      const answer = await follow(atlas + path)
      assert.equal(answer.status, 302, path)
      assert.equal(location(answer), atlas + '/', path)
    }
  })

  await t.test('breach는 둘러보기 화면을 돌리고 전투는 연다', async () => {
    const answer = await get(breach + '/game-map/explore.html?city=seoul&view=3d')
    assert.deepEqual([answer.status, location(answer)], [302, breach + '/'])
    for (const path of ['/game-map/battle.html?city=seoul&view=3d&battle=1', '/?city=seoul&view=3d&battle=1', '/game-map/index.html?city=seoul&view=3d&battle=1']) {
      assert.equal((await get(breach + path)).status, 200, path)
    }
  })

  const entries = [['/', 'home'], ['/game-map', 'map'], ['/game-map/home.html', 'home'], ['/?city=seoul&view=3d', 'map'], ['/game-map/index.html?city=gwangju&view=3d', 'map']]
  const checkEntries = async send => {
    for (const [host, title] of [[atlas, 'Seoul Atlas'], [breach, 'Seoul Breach']]) for (const [path, name] of entries) {
      const answer = await send(host + path)
      assert.equal(answer.status, 200, host + path)
      assert.ok(answer.body.includes(`<title>${title}</title>`) && answer.body.includes(`<body>${name}</body>`), `${host}${path}: ${answer.body}`)
    }
  }

  await t.test('단독 도메인의 첫 화면과 도시 링크는 자기 이름으로 연다', () => checkEntries(get))

  await t.test('전체 코스를 켜도 단독 도메인의 첫 화면은 앱으로 가지 않는다', async () => {
    const full = await start({ LOCATIONQUEST_FULL_GAME: 'on' })
    await checkEntries(full)
    assert.equal((await full(mains[0] + '/')).headers.get('x-app'), '1')
  })

  await t.test('지문을 등록하기 전의 assetlinks.json 은 단독 도메인에서 404이고 앱을 부르지 않는다', async () => {
    for (const host of alone) {
      const answer = await get(host + '/.well-known/assetlinks.json')
      assert.deepEqual([answer.status, answer.body, answer.headers.get('x-app')], [404, '', null], host)
      assert.match(answer.headers.get('cache-control'), /no-store/, host)
    }
    for (const host of mains) assert.equal((await get(host + '/.well-known/assetlinks.json')).body, 'app /.well-known/assetlinks.json', host)
  })

  await t.test('지도 API·법적 고지·방문 신호·이름이 비슷한 경로는 열려 있다', async () => {
    for (const host of [atlas, breach]) {
      for (const path of ['/api/map/sights', '/api/map/buildings/1', '/api/me/next', '/api/me/places', '/api/failures', '/licenses', '/privacy', '/administrator', '/accounts']) {
        const answer = await get(host + path)
        assert.deepEqual([answer.status, answer.body], [200, 'app ' + path], host + path)
      }
      assert.equal((await get(host + '/manifest.webmanifest')).status, 200, host)
      // The same signal the map page sends; the worker counts it itself.
      const visit = await get(host + '/api/visits', 'POST', { origin: host, 'user-agent': 'Mozilla/5.0 Safari', 'cf-connecting-ip': '203.0.113.9' },
        JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', step: 'open', device: 'phone', source: 'search' }))
      assert.equal(visit.status, 204, host)
    }
  })

  await t.test('본 도메인과 localhost는 그대로다', async () => {
    for (const host of mains) {
      const admin = await get(host + '/admin')
      assert.deepEqual([admin.status, location(admin)], [307, '/login'], host)
      for (const path of ['/login', '/account', '/api/admin/session']) assert.equal((await get(host + path)).body, 'app ' + path, host + path)
      for (const [path, name] of [['/game-map/explore.html', 'explore'], ['/game-map/battle.html', 'battle'], ['/game-map/index.html?battle=1', 'map'], ['/game-map', 'map'], ['/', 'home']]) {
        const answer = await get(host + path)
        assert.equal(answer.status, 200, host + path)
        assert.ok(answer.body.includes('<title>LocationQuest</title>') && answer.body.includes(`<body>${name}</body>`), host + path)
      }
    }
  })

  const sites = [[atlas, 'atlas', 'Seoul Atlas'], [breach, 'breach', 'Seoul Breach'], [mains[0], 'main', 'LocationQuest']]
  const content = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, 'u'))?.[1]
  const card = async (address, site, tongue, headers) => {
    const [host, mode, name] = site, answer = await get(address, 'GET', headers), at = `${address} ${JSON.stringify(headers ?? {})}`
    assert.equal(answer.status, 200, at)
    assert.equal(content(answer.body, 'og:site_name'), name, at)
    assert.equal(content(answer.body, 'og:image'), `${host}/share/cards/${mode}-${tongue}.png`, at)
    assert.equal(content(answer.body, 'twitter:image'), content(answer.body, 'og:image'), at)
    assert.equal(content(answer.body, 'og:locale'), { en: 'en_US', ko: 'ko_KR', ja: 'ja_JP', de: 'de_DE' }[tongue], at)
    assert.match(answer.headers.get('vary'), /Accept-Language/u, at)
    return answer
  }

  await t.test('첫 화면의 미리보기는 기본 영어이고 ?lang 과 Accept-Language 를 따른다', async () => {
    for (const site of sites) {
      const [host] = site
      assert.equal(content((await card(host + '/', site, 'en')).body, 'og:url'), host + '/')
      for (const tongue of ['ko', 'en', 'ja', 'de']) {
        const answer = await card(`${host}/?lang=${tongue}`, site, tongue, { 'accept-language': 'fr, ko;q=0.5' })
        assert.equal(content(answer.body, 'og:url'), `${host}/?lang=${tongue}`)
        assert.match(answer.body, /<body>home<\/body>/u)
      }
      for (const [header, tongue] of [['ko-KR,ko;q=0.9,en;q=0.8', 'ko'], ['ja', 'ja'], ['en;q=0.2,de;q=0.9', 'de'], ['fr-FR', 'en']]) await card(host + '/', site, tongue, { 'accept-language': header })
      await card(host + '/?lang=xx', site, 'de', { 'accept-language': 'de' })
      await card(host + '/game-map/home.html?lang=ko', site, 'ko')
      const empty = await get(host + '/?lang=ko', 'HEAD')
      assert.deepEqual([empty.status, empty.body, empty.headers.get('vary')?.includes('Accept-Language')], [200, '', true], host)
      for (const tongue of ['en', 'ko', 'ja', 'de']) {
        const picture = await get(`${host}/share/cards/${site[1]}-${tongue}.png`)
        assert.deepEqual([picture.status, picture.headers.get('content-type')], [200, 'image/png'], host + tongue)
      }
    }
  })

  await t.test('파비콘과 홈 화면 아이콘은 200이고 아틀라스는 자기 그림이다', async () => {
    const icons = [['/favicon.ico', /^image\/(x-icon|vnd\.microsoft\.icon)/u], ['/apple-touch-icon.png', /^image\/png/u], ['/icon-192.png', /^image\/png/u]]
    for (const host of [...alone, ...mains]) for (const [path, type] of icons) for (const method of ['GET', 'HEAD']) {
      const answer = await get(host + path, method), at = `${method} ${host}${path}`
      assert.equal(answer.status, 200, at)
      assert.match(answer.headers.get('content-type'), type, at)
      const own = host.includes('atlas') && path !== '/icon-192.png'
      if (method === 'GET') assert.deepEqual(answer.bytes, await original((own ? 'icons/atlas' : '') + path), at)
    }
    for (const [host, mode] of sites) {
      const html = (await get(host + '/')).body
      assert.equal(html.includes('href="/icons/atlas/icon-192.png"'), mode === 'atlas', host)
      assert.equal(html.includes(`href="/icons/${mode}/manifest.webmanifest"`), mode !== 'main', host)
    }
  })
})
