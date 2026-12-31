// iPhone 플레이 중 웹 프로세스 종료 원인(전환 누적·로컬 앱 RAM 보관·종료 미정리) 회귀 시험
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { tilePictures } from './battle/navigation-maps/tile-pictures.js';
import { openingSound } from './battle/opening/sound.js';
import { prepareOpeningView } from './battle/opening/view.js';
import { closeAudioContexts, gameAudioContext, musicAudioContext } from '../../game-mode/src/audio/context.js';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('로컬 앱(tauri://)의 soundtrack은 일괄 6곡 적재를 건너뛰고 메모리에 최대 1곡만 둔다', async t => {
  const prev = { location: globalThis.location, caches: globalThis.caches, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, prev));
  const asked = [];
  globalThis.location = { protocol: 'tauri:', hostname: 'localhost', origin: 'tauri://localhost' };
  globalThis.caches = { open: async () => { throw new Error('SecurityError'); } };
  globalThis.fetch = async url => { asked.push(url); return new Response('m4a:' + url); };
  const mod = await import('../../game-mode/src/ui/soundtrack.js?local-exit-test');
  await mod.soundtrack();
  assert.equal(asked.length, 0);
  assert.deepEqual(mod.soundtrackStats(), { held: 0, bytes: 0 });
  const a = await mod.songOf('a.m4a');
  assert.equal(await a.text(), 'm4a:/game-mode/audio/ost/a.m4a');
  assert.equal(mod.soundtrackStats().held, 1);
  const b = await mod.songOf('b.m4a');
  assert.equal(await b.text(), 'm4a:/game-mode/audio/ost/b.m4a');
  assert.equal(mod.soundtrackStats().held, 1);
  mod.clearSoundtrack();
  assert.deepEqual(mod.soundtrackStats(), { held: 0, bytes: 0 });
});

test('오프닝 음원 dispose는 Blob URL을 해제하고 대기 뷰 dispose는 #fx-canvas 크기를 0으로 비운다', t => {
  const prev = {
    Audio: globalThis.Audio, URL: globalThis.URL, document: globalThis.document,
    window: globalThis.window, ResizeObserver: globalThis.ResizeObserver, getComputedStyle: globalThis.getComputedStyle,
  };
  t.after(() => Object.assign(globalThis, prev));
  const revoked = [];
  let loaded = 0, paused = 0;
  globalThis.Audio = class {
    constructor() { this.src = ''; }
    pause() { paused++; }
    load() { loaded++; }
    removeAttribute() { this.src = ''; }
  };
  globalThis.URL = { createObjectURL: () => 'blob:opening-music-1', revokeObjectURL: url => revoked.push(url) };
  const sound = openingSound({ music: new Blob(['music']), voices: {} });
  sound.dispose();
  sound.dispose();
  assert.deepEqual(revoked, ['blob:opening-music-1']);
  assert.ok(paused >= 1 && loaded >= 1);

  const fxCanvas = { parentElement: { querySelector: () => ({ width: 286, height: 104, getContext: () => ({}) }) }, getContext: () => ({}) };
  const element = () => ({ className: '', style: {}, textContent: '', classList: { toggle() {}, remove() {} }, querySelector: element });
  const nodes = new Map([['#fx-canvas', fxCanvas]]);
  const root = {
    id: '', dataset: {}, clientWidth: 640, clientHeight: 360,
    querySelector(id) {
      if (!nodes.has(id)) nodes.set(id, { ...element(), getContext: () => ({}), querySelectorAll: () => Array.from({ length: 12 }, element) });
      return nodes.get(id);
    },
    remove() {},
  };
  globalThis.document = { createElement: () => root, body: { append() {} } };
  globalThis.window = new EventTarget();
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0px' });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const view = prepareOpeningView(Array.from({ length: 10 }, () => ({ src: './x.jpg' })), 'ko', true);
  assert.deepEqual([fxCanvas.width, fxCanvas.height], [640, 360]);
  view.dispose();
  assert.deepEqual([fxCanvas.width, fxCanvas.height], [0, 0]);
});

test('작은 지도 tilePictures는 닫힌 조각의 캔버스를 즉시 비우고 dispose 때 전체를 정리한다', t => {
  const prev = { document: globalThis.document, window: globalThis.window };
  t.after(() => Object.assign(globalThis, prev));
  const canvases = [];
  const ctx = new Proxy({}, {
    get: (_, key) => key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
    set: () => true,
  });
  const queued = [];
  globalThis.document = { createElement: () => { const c = { width: 0, height: 0, getContext: () => ctx }; canvases.push(c); return c; } };
  globalThis.window = { requestIdleCallback: fn => { queued.push(fn); return queued.length; }, cancelIdleCallback() {} };
  const empty = { surface: { water: [] }, structures: { buildings: [] }, mobility: { roads: [], bridges: [] } };
  const tileA = { id: 'a', data: empty }, tileB = { id: 'b', data: empty };
  const field = { tiles: new Map([['a', tileA], ['b', tileB]]) };
  const pics = tilePictures(field, { size: 100 }, 1);
  while (queued.length) queued.shift()({ timeRemaining: () => 50 });
  assert.equal(canvases.length, 2);
  assert.deepEqual(canvases.map(c => c.width), [100, 100]);
  assert.equal(pics.of(tileA), canvases[0]);
  field.tiles.delete('a');
  assert.equal(pics.of(tileA), undefined);
  assert.deepEqual([canvases[0].width, canvases[0].height], [0, 0]);
  assert.deepEqual([canvases[1].width, canvases[1].height], [100, 100]);
  pics.dispose();
  assert.deepEqual([canvases[1].width, canvases[1].height], [0, 0]);
});

test('closeAudioContexts는 효과음·음악 오디오 장치를 모두 닫고, SoundLibrary는 디코딩 완료 후 OfflineAudioContext를 비운다', async t => {
  const prev = {
    window: globalThis.window, AudioContext: globalThis.AudioContext, OfflineAudioContext: globalThis.OfflineAudioContext,
    location: globalThis.location, fetch: globalThis.fetch,
  };
  t.after(() => { closeAudioContexts(); Object.assign(globalThis, prev); });
  const closed = [];
  class FakeAudioContext {
    constructor(opts) { this.opts = opts; this.state = 'running'; this.currentTime = 1; }
    addEventListener() {}
    close() { this.state = 'closed'; closed.push(this.opts.latencyHint); return Promise.resolve(); }
    decodeAudioData(buf) { return Promise.resolve({ duration: 1, bytes: buf.byteLength }); }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  globalThis.AudioContext = FakeAudioContext;
  const g = gameAudioContext(), m = musicAudioContext();
  assert.ok(g && m);
  closeAudioContexts();
  assert.deepEqual(closed, ['interactive', 'playback']);

  let offlineCreated = 0;
  globalThis.OfflineAudioContext = class {
    constructor() { offlineCreated++; }
    decodeAudioData() { return Promise.resolve({ duration: 0.5 }); }
  };
  globalThis.location = { origin: 'https://lq.test' };
  globalThis.fetch = async () => new Response(new Uint8Array(8));
  const lib = new SoundLibrary({ ctx: new FakeAudioContext({ latencyHint: 'interactive' }), master: {} });
  lib.defs.set('hit', { urls: ['https://lq.test/hit.ogg'], rate: 22050 });
  await lib._decodeJobs([['hit', 'https://lq.test/hit.ogg']], 1);
  assert.equal(offlineCreated, 1);
  assert.equal(lib._offline.size, 0);
  assert.equal(lib.buffers.get('hit')?.length, 1);
});

test('문서 이탈 정리·로컬 앱 2D 프리페치 차단·창 교체 프로세스 분리 계약이 유지된다', () => {
  const opening = read('./mapped/opening/index.js');
  assert.match(opening, /leave\(\)\s*\{[\s\S]*dispose\(now\.renderer\)[\s\S]*dispose\(parked\.renderer,\s*parked\.mount\)[\s\S]*dispose\(staged\.renderer,\s*staged\.mount\)/);

  assert.match(read('./shared/page-entry.js'), /addEventListener\('pagehide', \(\{ persisted \}\) => \{ if \(!persisted\) close\(\); \}/);
  for (const file of ['./explore/page.js', './battle/on-page/page.js']) {
    const page = read(file);
    assert.match(page, /pageLifetime\([\s\S]*map\.leave\(\)[\s\S]*shelf\.clear\?\.\(\)[\s\S]*closePackWorkers/);
    assert.match(page, /window\.__lqResources\s*=/);
  }
  assert.match(read('./battle/on-page/music.js'), /clearSoundtrack\(\)[\s\S]*closeAudioContexts\(\)/);

  const worldMap = read('./world-real/map.js');
  assert.match(worldMap, /lifetime\.defer\(shareFrame\(renderer\)\.dispose\)/);
  assert.match(worldMap, /lifetime\.defer\(closePackWorkers\)/);

  const prefetch = read('./battle/on-page/prefetch.js');
  assert.match(prefetch, /isLocalApp\(\)/);
  assert.doesNotMatch(prefetch, /pixel-real/);

  const pixelTiles = read('./pixel-real/tiles.js');
  assert.match(pixelTiles, /tile\.canvas\.width\s*=\s*tile\.canvas\.height\s*=\s*0/);
  const pixelMap = read('./pixel-real/map.js');
  assert.match(pixelMap, /canvas\.width\s*=\s*canvas\.height\s*=\s*0/);

  const freshPage = read('./mapped/fresh-page.js');
  assert.match(freshPage, /openPage/);
  const entryPass = read('./shared/entry-pass.js');
  assert.match(entryPass, /\/__app\/open-page/);
  for (const caller of ['./shared/entry-pass.js', './mapped/open-failure.js', './mapped/overlay.js', './shared/loading-cover.js', './main.js']) {
    assert.match(read(caller), /openPage/, caller);
  }

  const webRs = read('../../tauri/src-tauri/src/web.rs');
  assert.match(webRs, /MAP_PAGE_COOP/);
  assert.match(webRs, /Cross-Origin-Opener-Policy/);
  assert.match(webRs, /same-origin/);
  assert.match(webRs, /unsafe-none/);
  assert.match(webRs, /parse_open_page/);
  assert.match(webRs, /handoff_script/);

  const libRs = read('../../tauri/src-tauri/src/lib.rs');
  assert.match(libRs, /struct ActiveWindow/);
  assert.match(libRs, /fn active_window/);
  assert.match(libRs, /fn is_active_window/);
  assert.match(libRs, /fn open_page/);
  assert.doesNotMatch(libRs, /webview_label\(\)\s*==\s*"main"/);
});

test('로컬 앱(tauri://)에서 openPage는 pagehide 이후 sessionStorage·history.state를 스냅샷해 /__app/open-page로 전달하고 중복 openCity를 막는다', async () => {
  const { openPage } = await import('./mapped/fresh-page.js');
  const { openCity } = await import('./shared/entry-pass.js');
  const store = new Map([
    ['lq:entry-pass', '{"mode":"explore"}'],
    ['lq:battle-preparing', '1'],
    ['lq:reloaded-release', '/assets/a.js'],
    ['lq:reopened-graphics', '1'],
    ['lq:closed-graphics', '1'],
    ['lq:ios-test-key', 'ok'],
  ]);
  const sent = [];
  let pagehideCount = 0;
  const page = {
    location: { protocol: 'tauri:', hostname: 'localhost', href: 'tauri://localhost/game-map/home.html', assign() { throw new Error('fallback'); }, reload() { throw new Error('fallback'); } },
    history: { state: { argosCheckpoint: { clock: 7 } }, replaceState(s) { this.state = s; } },
    sessionStorage: {
      get length() { return store.size; },
      key: i => [...store.keys()][i] ?? null,
      getItem: k => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: k => store.delete(k),
    },
    dispatchEvent(ev) {
      if (ev?.type === 'pagehide') {
        pagehideCount++;
        store.set('lq-map-music-recovery', '{"playing":true}');
      }
    },
    async fetch(url, opts) { sent.push([url, JSON.parse(opts.body)]); return { ok: true, status: 204 }; },
  };
  assert.equal(await openPage('/game-map/index.html?city=gwangju&view=3d', page), true);
  assert.equal(openCity('/game-map/index.html?city=seoul&view=3d', page), false);
  assert.equal(store.get('lq:entry-pass'), '{"mode":"explore"}');
  assert.equal(pagehideCount, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], '/__app/open-page');
  assert.equal(sent[0][1].url, 'tauri://localhost/game-map/index.html?city=gwangju&view=3d');
  assert.equal(sent[0][1].session['lq:entry-pass'], '{"mode":"explore"}');
  assert.equal(sent[0][1].session['lq-map-music-recovery'], '{"playing":true}');
  assert.equal(sent[0][1].session['lq:ios-test-key'], 'ok');
  assert.ok(sent[0][1].session['lq:left-state']);
  assert.deepEqual(sent[0][1].state, { argosCheckpoint: { clock: 7 } });
});

test('Storage 접두사 래퍼 환경에서도 openPage는 래핑된 키·미접두사 lq:left-state를 모두 스냅샷하고 __lq_swapped_ 표식은 건너뛴다', async () => {
  const { openPage } = await import('./mapped/fresh-page.js');
  const raw = new Map([
    ['ns:lq:entry-pass', '{"mode":"explore"}'],
    ['ns:lq:ios-test-step', 'flat'],
    ['ns:__lq_swapped_1', '1'],
    ['__lq_swapped_2', '1'],
    ['lq:left-state', '{"href":"tauri://localhost/game-map/home.html","at":1,"state":{"kept":true}}'],
  ]);
  const sent = [];
  const storage = new Proxy({
    get length() { return raw.size; },
    key: i => [...raw.keys()][i] ?? null,
    getItem: k => raw.get('ns:' + k) ?? null,
    setItem: (k, v) => raw.set('ns:' + k, String(v)),
    removeItem: k => raw.delete('ns:' + k),
  }, {
    get(target, prop) {
      if (prop in target) {
        const val = target[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      }
      return typeof prop === 'string' ? raw.get(prop) : undefined;
    },
  });
  const page = {
    location: { protocol: 'tauri:', hostname: 'localhost', href: 'tauri://localhost/game-map/home.html', assign() {}, reload() {} },
    history: { state: null, replaceState(s) { this.state = s; } },
    sessionStorage: storage,
    dispatchEvent() {},
    async fetch(url, opts) { sent.push([url, JSON.parse(opts.body)]); return { ok: true, status: 204 }; },
  };
  assert.equal(await openPage('/game-map/home.html?city=seoul&view=2d', page), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].session['ns:lq:entry-pass'], '{"mode":"explore"}');
  assert.equal(sent[0][1].session['ns:lq:ios-test-step'], 'flat');
  assert.equal(sent[0][1].session['lq:left-state'], '{"href":"tauri://localhost/game-map/home.html","at":1,"state":{"kept":true}}');
  assert.equal('ns:__lq_swapped_1' in sent[0][1].session, false);
  assert.equal('__lq_swapped_2' in sent[0][1].session, false);

  const plainMap = new Map([['ns:lq:entry-pass', '{"mode":"battle"}']]);
  const plainSent = [];
  assert.equal(await openPage('/game-map/home.html?city=seoul&battle=1', {
    location: page.location,
    history: { state: null, replaceState() {} },
    sessionStorage: {
      get length() { return plainMap.size; },
      key: i => [...plainMap.keys()][i] ?? null,
      getItem: k => plainMap.get('ns:' + k) ?? null,
      setItem: (k, v) => plainMap.set('ns:' + k, String(v)),
      removeItem: k => plainMap.delete('ns:' + k),
    },
    dispatchEvent() {},
    async fetch(url, opts) { plainSent.push([url, JSON.parse(opts.body)]); return { ok: true, status: 204 }; },
  }), true);
  assert.equal(plainSent[0][1].session['ns:lq:entry-pass'], '{"mode":"battle"}');
});
