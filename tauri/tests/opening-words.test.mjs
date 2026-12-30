// 정본: [첫 화면의 준비](../../design/UI-CANON.md#첫-화면의-준비)
// 본체의 같은 코드를 웹 그대로와, 앱 빌드의 설정이 파일을 바꿔 넣은 판으로 읽어 지도를 여는 동안의 안내를 견준다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import config from '../scripts/site.config.mjs';

const plugin = config.plugins.find(each => each?.name === 'argos-app'), src = new URL('../../game-map/src/', import.meta.url);
const mark = '?app', tongues = ['ko', 'en', 'ja', 'de'], wrong = /인터넷|통신|브라우저|탭|메모리|internet|connection has|browser|\btabs?\b|memory|インターネット|通信|ブラウザ|タブ|メモリ|Verbindung steht|Speicher/i;
// 앱 판으로 부른 모듈이 부르는 것도 모두 앱 판이다. 어느 파일을 바꿀지는 실제 플러그인이 정한다.
const hooks = registerHooks({ resolve(id, context, next) {
  if (!context.parentURL?.endsWith(mark)) return next(id, context);
  const own = plugin.resolveId(id, fileURLToPath(context.parentURL.slice(0, -mark.length)));
  const found = next(own ? pathToFileURL(own).href : id, context);
  return found.url.startsWith('file:') && !found.url.endsWith('.json') ? { ...found, url: found.url + mark } : found;
} });
async function edition(tail) {
  const load = path => import(new URL(path, src).href + tail);
  const [boot, overlay, failure, freshPage, words, arrivals, copy] = await Promise.all(['boot.js', 'mapped/overlay.js', 'mapped/open-failure.js', 'mapped/fresh-page.js', 'shared/opening-words.js', '../../game-mode/src/arrivals.js', 'shared/copy/index.js'].map(load));
  return { boot, overlay, failure, freshPage, words, arrivals, copy };
}
// 진입 파일이 아닌 모듈은 바꿔 넣기를 거쳐야 하므로, 글은 그것을 읽는 모듈의 눈으로 다시 읽는다.
const web = await edition(''), app = await edition(mark);
app.words = await import('../web/offline.js');
test.after(() => hooks.deregister());

const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(setImmediate); };
const pass = async (t, ms) => { for (let left = ms; left > 0; left -= 250) { t.mock.timers.tick(250); await settle(); } };
const element = tag => ({ tag, dataset: {}, children: [], textContent: '', append(...nodes) { for (const node of nodes) node.remove = () => { this.children = this.children.filter(child => child !== node); }; this.children.push(...nodes); }, replaceChildren(...nodes) { this.children = nodes; },
  after(node) { this.next = node; } });
function curtain() {
  const nodes = { '.boot-phase': { dataset: {} }, '.boot-stalled': { textContent: '' }, '.boot-retry': Object.assign(new EventTarget(), { hidden: true }), '#boot-poster': { remove() {} } };
  return { nodes, querySelector: name => nodes[name], querySelectorAll: () => [], setAttribute() {}, remove() {} };
}
/** 파일 하나를 기다리는 페이지. 아무것도 오지 않는다. */
function stand(t, { arrivals }, more = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const kept = ['document', 'location', 'localStorage'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]), page = { reloads: 0, tongue: 'ko' };
  const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  put('document', { hidden: false, createElement: element, body: { dataset: {}, append() {} }, ...more });
  put('location', { search: '', reload: () => page.reloads++ });
  put('localStorage', { getItem: () => page.tongue });
  const done = arrivals.expect();
  t.after(() => { done(); for (const [name, own] of kept) if (own) Object.defineProperty(globalThis, name, own); else delete globalThis[name]; });
  return page;
}
const seen = nodes => nodes.map(({ tag, textContent }) => [tag, textContent]);

for (const [name, made, cover, map] of [
  ['웹', web, ['통신이 멈췄습니다. 인터넷 연결을 확인하고 다시 시도하세요.', 'The connection has stalled. Check your internet connection and try again.', '通信が止まりました。インターネット接続を確認して、もう一度お試しください。', 'Die Verbindung steht still. Prüfe deine Internetverbindung und versuche es erneut.'], ['통신이 멈췄습니다.', '인터넷 연결을 확인하고 다시 여세요.']],
  ['앱', app, ['불러오는 데 시간이 걸립니다.', 'Loading is taking a while.', '読み込みに時間がかかっています。', 'Das Laden dauert länger.'], ['불러오는 데 시간이 걸립니다.']],
]) {
  test(name + '의 로딩 막은 네 언어로 알리고, 다시 오면 거두고, 단추는 페이지를 새로 연다', async t => {
    let copy;
    const page = stand(t, made, { getElementById: () => ({ content: { firstElementChild: { cloneNode: () => copy = curtain() } } }) }), said = [], keys = [];
    for (page.tongue of tongues) {
      const shown = made.boot.coverLoading(true), { '.boot-stalled': word, '.boot-retry': retry } = copy.nodes;
      await pass(t, 9500);
      assert.deepEqual([word.textContent, retry.hidden], ['', true], '10초 전에는 알리지 않는다');
      await pass(t, 750);
      said.push(word.textContent); keys.push(retry.textContent);
      assert.deepEqual([retry.hidden, word.lang], [false, page.tongue]);
      retry.dispatchEvent(new Event('click'));
      made.arrivals.arrived();
      await pass(t, 250);
      assert.deepEqual([word.textContent, retry.hidden], ['', true]);
      shown.close();
    }
    assert.deepEqual(said, cover);
    assert.deepEqual(keys, ['다시 시도', 'Try again', '再試行', 'Erneut versuchen']);
    assert.equal(page.reloads, 4);
  });

  test(name + '의 막 없는 지도는 판 아래에 알리고 다시 오면 뗀다', async t => {
    const page = stand(t, made), host = element('div'), panel = made.overlay.mapOverlay(host, () => false);
    panel.show('3D 지도 여는 중');
    await pass(t, 10_250);
    assert.deepEqual(seen(host.children), [['h2', '3D 지도 여는 중'], ...map.map(text => ['p', text]), ['button', '다시 열기']]);
    host.children.at(-1).onclick();
    assert.equal(page.reloads, 1);
    made.arrivals.arrived();
    await pass(t, 250);
    assert.deepEqual(seen(host.children), [['h2', '3D 지도 여는 중']]);
    panel.hide();
  });

  test(name + '의 지도 코드가 오지 않을 때의 판도 같은 글과 다시 열기 단추를 쓴다', async t => {
    const source = readFileSync(new URL('main.js', src), 'utf8'), offer = source.slice(source.indexOf('function offerReload('), source.indexOf('\n}\n', source.indexOf('function offerReload(')) + 2);
    assert.match(source, /import \{ stalledMap \} from '\.\/shared\/opening-words\.js';/);
    assert.match(source, /watchQuiet\(stalled => stalled && offerReload\(stalledMap\)\)/);
    const host = element('div'), page = stand(t, made, { getElementById: () => host });
    let allowed = 0;
    new Function('say', 'allowReopen', 'openPage', offer + '\nreturn offerReload;')(text => text, () => allowed++, made.freshPage.openPage)(made.words.stalledMap);
    const [heading, retry] = host.children;
    assert.deepEqual([heading.textContent, heading.next?.textContent].filter(Boolean), map);
    assert.equal(retry.textContent, '다시 열기');
    assert.equal(allowed, 0, '누르기 전에는 통행증을 남기지 않는다');
    retry.onclick();
    assert.deepEqual([allowed, page.reloads], [1, 1]);

    // 로컬 앱(tauri://)에서는 offerReload -> openPage가 /__app/open-page로 창 교체를 요청한다.
    const sent = [];
    const tauriLocation = { protocol: 'tauri:', hostname: 'localhost', href: 'tauri://localhost/game-map/home.html', reload() { throw new Error('fallback'); } };
    const fetchDesc = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    Object.defineProperty(globalThis, 'location', { value: tauriLocation, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'fetch', { value: async (url, opts) => { sent.push([url, JSON.parse(opts.body)]); return { ok: true, status: 204 }; }, configurable: true, writable: true });
    t.after(() => { if (fetchDesc) Object.defineProperty(globalThis, 'fetch', fetchDesc); else delete globalThis.fetch; });
    retry.onclick();
    await settle();
    assert.equal(allowed, 2);
    assert.equal(sent.length, 1);
    assert.equal(sent[0][0], '/__app/open-page');
    assert.equal(sent[0][1].url, tauriLocation.href);
  });
}

const reasons = ({ GraphicsLost }) => [new GraphicsLost(), new Error('THREE.WebGLRenderer: Error creating WebGL context.'), new TypeError('Load failed'), new TypeError('Importing a module script failed.'), new Error('그 밖')];

test('열지 못한 까닭은 두 판이 같게 가르고, 앱은 인터넷과 브라우저와 메모리를 말하지 않는다', () => {
  const [ofWeb, ofApp] = [web, app].map(({ failure }) => reasons(failure).map(failure.openFailure)), files = { title: '지도 파일을 받지 못했습니다.', action: '인터넷 연결을 확인하고 다시 여세요.', reload: true };
  assert.deepEqual(ofWeb, [
    { title: '기기의 메모리가 모자라 지도가 닫혔습니다.', action: '다른 앱과 탭을 닫고 다시 여세요.', reload: true },
    { title: '3D 화면을 만들지 못했습니다.', action: '다른 탭을 닫고 브라우저를 완전히 종료한 뒤 다시 여세요.', reload: true },
    files, files, { title: '지도 자료를 열 수 없습니다.' }]);
  const local = { title: '지도 파일을 열지 못했습니다.', reload: true };
  assert.deepEqual(ofApp, [
    { title: '그래픽 연결이 끊겨 지도가 닫혔습니다.', reload: true },
    { title: '3D 화면을 만들지 못했습니다.', action: '앱을 완전히 종료한 뒤 다시 여세요.', reload: true },
    local, local, { title: '지도 자료를 열 수 없습니다.' }]);
});

test('앱의 첫 화면은 할 일이 없는 실패에도 다시 시도 단추와 그 단추가 하는 일을 보인다', t => {
  const nodes = { '.boot-loading strong': { dataset: {} }, '.boot-phase': { dataset: {} }, '.boot-stalled': {}, '.boot-retry': Object.assign(new EventTarget(), { hidden: true }), '.boot-counts': { querySelectorAll: () => [] }, nav: { querySelector: () => null, closest: () => null } }, tags = new Set();
  const screen = { dataset: {}, isConnected: true, querySelector: name => nodes[name], querySelectorAll: () => [], hasAttribute: name => tags.has(name), toggleAttribute: (name, on) => on ? tags.add(name) : tags.delete(name) };
  const page = stand(t, app, { getElementById: id => id === 'boot' ? screen : null });
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { delete globalThis.matchMedia; });
  t.mock.method(globalThis, 'fetch', async () => {});
  app.boot.mountBoot().failed(app.failure.openFailure(new TypeError('Load failed')));
  assert.deepEqual([nodes['.boot-loading strong'].textContent, nodes['.boot-phase'].textContent, nodes['.boot-retry'].hidden], ['지도 파일을 열지 못했습니다.', '다시 시도하면 첫 화면을 새로 불러옵니다.', false]);
  nodes['.boot-retry'].dispatchEvent(new Event('click'));
  assert.equal(page.reloads, 1);
});

test('앱의 글은 네 언어에 모두 있고 웹에만 맞는 말이 없다', async () => {
  const { stalledCover, stalledMap, openingFailures, lateLink } = app.words, texts = [stalledMap, ...Object.values(openingFailures)].flatMap(({ title, action }) => [title, action]).filter(Boolean);
  assert.deepEqual(Object.keys(app.words).filter(name => name in web.words).sort(), Object.keys(web.words).sort(), '바꿔 넣는 파일은 원래 파일의 것을 모두 내놓는다');
  assert.deepEqual(Object.keys(stalledCover), tongues);
  for (const text of [...texts, lateLink, ...Object.values(stalledCover).flat()]) assert.doesNotMatch(text, wrong);
  for (const tongue of ['en', 'ja', 'de']) {
    const packs = await Promise.all(['', 'explore/'].map(folder => import(new URL(`shared/copy/${folder}${tongue}.js`, src).href)));
    for (const text of texts) {
      const said = packs.map(({ ui }) => ui[text]).find(Boolean);
      assert.ok(said, tongue + ': ' + text);
      assert.doesNotMatch(said, wrong);
    }
  }
});

test('첫 HTML 의 늦을 때 링크는 앱에서만 바뀌고, 찾지 못하면 빌드를 멈춘다', () => {
  const markup = readFileSync(new URL('boot.inc', src), 'utf8'), old = '통신이 멈췄습니다. 인터넷 연결을 확인하고 여기를 눌러 다시 시도하세요.';
  assert.equal(markup.split(old).length, 2, '웹의 글은 그대로다');
  assert.equal(plugin.api.bootMarkup(markup), markup.replace(old, app.words.lateLink));
  assert.throws(() => plugin.api.bootMarkup('<a>다른 화면</a>'), /찾지 못했습니다/);
  assert.deepEqual(config.plugins.filter(each => each?.api?.bootMarkup), [plugin], '웹의 설정에는 바꾸는 플러그인이 없다');
  const build = readFileSync(new URL('../vite.config.js', src), 'utf8');
  assert.match(build, /plugins\.reduce\(\(text, \{ api \}\) => api\?\.bootMarkup\?\.\(text\) \?\? text, bootMarkup\(\)\)/);
});
