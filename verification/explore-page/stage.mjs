// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 홈, 둘러보기와 전투 문서을 node 에서 여는 무대. 문서·주소·방문 기록·저장소·시계는 대역이고 지도·작전 화면·시간 막대·자료 받기는 부른 차례와 인자를 적는다.
// 첫 화면, 장소 판, 모드 바꾸는 막, 이어 하기, 실패 안내, 걷는 길은 진짜 코드다.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { clock, faults, plain, said, say, spy, tick } from '../map-page/stage.mjs';
import { Element, Event, Target, openDocument } from './dom.mjs';

export { clock, faults, plain, said, say, spy, tick };
export const wait = (ms, value) => new Promise(done => { clock.timers.set(++clock.id, { at: clock.now + ms, run: () => done(value) }); });
/** 이름 → 던질 오류와 남은 횟수. */
export const broken = new Map();
/** 이름 붙은 고장이 남아 있으면 던진다. */
export function trip(name) {
  const left = broken.get(name);
  if (!left) return;
  if (left.times > 1) left.times--; else broken.delete(name);
  throw left.error;
}

const kit = globalThis.explorePageKit = { say, spy, wait, trip, touch: false, isLocalApp: () => false };
const src = new URL('../../game-map/src/', import.meta.url).href;
const make = lines => 'data:text/javascript,' + encodeURIComponent(`const kit = globalThis.explorePageKit; ${lines}`);
const pass = (...names) => make(names.map(name => `export const ${name} = (...args) => kit.${name}(...args);`).join(' '));
const stubs = {
  'world-real/map/explore-tools.js': make('export const mapMarks = () => {}, tourEditor = () => {}, exploreView = () => {}, exploreLife = () => {};'),
  'world-real/map.js': pass('makeMappedWorld'), 'pixel-real/map.js': pass('makePixelScene'), 'battle/on-map/index.js': make(`export const battleOnMap = '전투 자리';`),
  'battle/operation.js': pass('courseReady', 'prepareOperation', 'prepareOperationScreen', 'openOperation'), 'sound/ambience-synth.js': pass('prepareAmbience'),
  'mapped/timeline.js': pass('mountTimeline'), 'mapped/region-list.js': pass('regionList'), 'mapped/load-tiles.js': pass('loadTileIndex', 'loadTileAreas'),
  'mapped/load-scene.js': pass('holdScene', 'loadMappedScene', 'loadMappedRing', 'loadRegionPlaces', 'withRing'), 'shared/idle.js': pass('mountIdle'), 'explore/courses/index.js': pass('mountCourses'), 'shared/sound-settings.js': pass('openSoundSettings'),
  'world-real/launch-files.js': pass('launchTiles', 'receiveTiles', 'receiveModules'), 'battle/launch-surroundings.js': pass('receiveSurroundings'), 'battle/on-page/course-tiles.js': pass('courseTiles'), 'mapped/map-shelf.js': pass('mapShelf', 'mapPacks', 'isLocalApp'),
  'mapped/building-settings.js': make(`export const publishedSettings = undefined, loadBuildingSettings = async () => ({});`),
  // 오프닝은 파일 목록과 그리는 쪽만 대역이다. 받기와 막을 고르는 일은 진짜 코드다.
  'ads/register-3d.js': make('export const billboards = () => {};'),
  'battle/on-page/music.js': make("export const battleMusic = () => ({ ready: Promise.resolve(), sync() {}, stats() {}, close() {}, stop() {} });"),
  'sound/ambience.js': make('export const mountAmbience = () => {};'),
  'battle/opening/assets.js': make(`export const music = '/game-map/assets/opening.mp3', pictures = [], voices = { 하나: '/game-map/assets/voice.mp3' };`), 'battle/opening/show.js': pass('openingShow'),
  'world-real/picture-size.js': make(`export let touch = false; export const paper = () => {}; kit.setTouch = on => { touch = on; };`),
};
for (const url of Object.values(stubs)) await import(url);
const mine = /game-map\/src\/(?:mapped\/home-flight|battle\/on-page\/|explore\/|mapped\/opening\/)/;
registerHooks({
  resolve(id, context, next) {
    const own = context.parentURL?.startsWith(src);
    if (own && id.endsWith('.css')) return { shortCircuit: true, url: make('') };
    if (own && id.endsWith('/game-mode/src/landscape.js')) {
      const found = next(id, context);
      return { shortCircuit: true, url: make(`export * from ${JSON.stringify(found.url)}; export const openLandscape = () => {};`) };
    }
    const found = next(id, context), stub = own && found.url.startsWith(src) && stubs[found.url.slice(src.length)];
    return stub ? { shortCircuit: true, url: stub } : found;
  },
  load(url, context, next) {
    if (!mine.test(url)) return next(url, context);
    return { shortCircuit: true, format: 'module', source: readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.BASE_URL', '"/game-map/"'.padEnd(24)).replaceAll('import.meta.env.DEV', 'false'.padEnd(19)) };
  },
});

const page = file => readFileSync(new URL('../../game-map/' + file, import.meta.url), 'utf8');
const homeMarkup = page('src/boot.inc'), loadingMarkup = page('src/shared/loading.inc');
const markup = {
  home: page('index.html').replace('<body data-page="home">', '<body data-page="home" data-boot>').replace('<!-- boot -->', homeMarkup),
  index: page('index.html').replace('<!-- boot -->', '<template id="boot-template">' + homeMarkup + '</template>'),
  explore: page('explore.html').replace('<!-- loading -->', loadingMarkup + '<template id="loading-template">' + loadingMarkup + '</template>'),
  battle: page('battle.html').replace('<!-- loading -->', loadingMarkup + '<template id="loading-template">' + loadingMarkup + '</template>'),
};
const store = kept => ({ kept, getItem: key => kept.get(key) ?? null, setItem(key, value) { if (kit.refuse) throw new Error('저장 거부'); kept.set(key, String(value)); }, removeItem: key => { kept.delete(key); } });

/** 탭 하나. 주소와 방문 기록, 저장소는 페이지를 새로 열어도 남는다. */
export function openTab(address, { server, reduced = false, framed = false, geolocation = true, saveData = false }) {
  const tab = { entries: [{ url: new URL(address, 'https://quest.test'), state: null, life: 0 }], at: 0, life: 0, leaving: undefined, local: store(new Map()), session: store(new Map()), spots: [], observers: 0 };
  const now = () => tab.entries[tab.at], copy = value => value === null || value === undefined ? null : structuredClone(value);
  const leave = (how, url) => { say('떠남 ' + how, url ?? ''); tab.leaving ??= { how, url }; };
  const write = (replace, state, url) => {
    const next = { url: url === undefined ? now().url : new URL(url, now().url), state: copy(state), life: tab.life };
    say(replace ? '주소 바꿈' : '주소 더함', next.url.pathname + next.url.search, next.state);
    if (replace) tab.entries[tab.at] = next; else tab.entries.splice(++tab.at, Infinity, next);
  };
  tab.go = async by => {
    const next = tab.entries[tab.at + by];
    if (!next) return false;
    const otherDocument = next.life !== tab.life;
    if (otherDocument) tab.window.dispatchEvent(new Event('pagehide', { persisted: false }));
    tab.at += by;
    if (otherDocument) tab.leaving = { how: by < 0 ? '뒤로' : '앞으로' };
    else tab.window.dispatchEvent(new Event('popstate', { state: next.state }));
    return true;
  };
  /** 새 문서를 연다. 앞 문서의 시계와 그림은 멈춘다. */
  tab.load = () => {
    clock.timers.clear(); clock.frames.clear(); tab.leaving = undefined; tab.life++; now().life = tab.life; tab.spots.length = 0;
    const file = now().url.pathname.split('/').at(-1);
    const name = file ? file.replace(/\.html$/, '') : 'home';
    const document = openDocument(markup[name] ?? markup.index);
    Element.prototype.animate = function (steps, { duration }) { say('움직임', this, steps, duration); return { finished: wait(duration), cancel() {} }; };
    Element.prototype.getContext = () => spy('화폭');
    const window = Object.assign(new Target(), {
      document, sessionStorage: tab.session, localStorage: tab.local, matchMedia: query => ({ matches: /reduced-motion/.test(query) && reduced }),
      performance: { getEntriesByType: () => [{ name: 'https://quest.test' + tab.loaded }] },
      location: {
        get href() { return now().url.href; }, get pathname() { return now().url.pathname; }, get search() { return now().url.search; },
        reload: () => leave('새로 고침'), assign: url => leave('이동', url), replace: url => leave('바꿔 엶', url),
      },
      history: { get state() { return copy(now().state); }, pushState: (state, _, url) => write(false, state, url), replaceState: (state, _, url) => write(true, state, url) },
      navigator: { connection: { saveData }, geolocation: geolocation ? { watchPosition(good, bad, options) { say('위치 켬', options); return tab.spots.push({ good, bad }); }, clearWatch: id => say('위치 끔', id) } : undefined },
      requestIdleCallback: run => { say('한가할 때'); return window.setTimeout(run, 50); },
      setTimeout: (run, ms = 0) => { clock.timers.set(++clock.id, { at: clock.now + ms, run }); return clock.id; },
      requestAnimationFrame: run => { clock.frames.set(++clock.id, run); return clock.id; },
      fetch: (url, options) => { say('물음 ' + url, options?.method, options?.body); return server(url, options); },
      setInterval: (run, ms) => { const id = ++clock.id, again = () => { clock.timers.set(id, { at: clock.now + ms, run: () => { again(); run(); } }); }; again(); return id; },
      clearInterval: id => { clock.timers.delete(id); }, clearTimeout: id => { clock.timers.delete(id); }, cancelAnimationFrame: id => { clock.frames.delete(id); },
      PerformanceObserver: class { observe() {} disconnect() {} }, Event, CustomEvent: Event, MutationObserver: class { observe() { tab.observers++; } disconnect() {} },
      HTMLImageElement: class { static [Symbol.hasInstance](one) { return one?.tag === 'img'; } }, HTMLCanvasElement: class { static [Symbol.hasInstance](one) { return one?.tag === 'canvas'; } },
    });
    tab.loaded = now().url.pathname + now().url.search;
    window.top = framed ? {} : window; window.window = window;
    for (const type of ['addEventListener', 'removeEventListener', 'dispatchEvent']) window[type] = Target.prototype[type].bind(window);
    tab.window = window; tab.document = document;
    for (const name of names) Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
  };
  return tab;
}
const names = ['window', 'document', 'sessionStorage', 'localStorage', 'matchMedia', 'location', 'history', 'navigator', 'setTimeout', 'requestAnimationFrame', 'fetch', 'setInterval', 'clearInterval', 'clearTimeout', 'cancelAnimationFrame',
  'PerformanceObserver', 'Event', 'CustomEvent', 'MutationObserver', 'HTMLImageElement', 'HTMLCanvasElement', 'addEventListener', 'removeEventListener', 'dispatchEvent'];
/** node 의 것을 되돌리는 함수를 돌려준다. */
export function borrow(onError) {
  const kept = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]), { now, mark } = performance, { error, warn } = console, stamp = Date.now;
  performance.now = () => clock.now; performance.mark = name => { say('표시 ' + name); }; Date.now = () => 1.79e12 + clock.now;
  console.error = failed => { onError(failed); say('기록된 오류', failed); };
  console.warn = failed => say('기록된 주의', failed);
  return () => {
    for (const [name, own] of kept) if (own) Object.defineProperty(globalThis, name, own); else delete globalThis[name];
    delete performance.now; delete performance.mark; if (performance.now !== now) performance.now = now; if (performance.mark !== mark) performance.mark = mark; Date.now = stamp; Object.assign(console, { error, warn });
  };
}
export { kit };
