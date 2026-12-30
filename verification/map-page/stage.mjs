// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도 화면(world-real/map.js)을 node 에서 여는 무대. 시계·화면 갱신·그래픽·조각 지도·전투·광고만 대신하고, 부른 차례와 인자를 적는다.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';

export const said = [];
export const clock = { now: 1000, renderMs: 3, growMs: 1, timers: new Map(), frames: new Map(), id: 0 };
export const faults = new Map();   // 이름 → 남은 실패 횟수
const n3 = n => Number.isFinite(n) ? String(+n.toFixed(3)) : String(n);
const spies = new WeakMap(), seen = new WeakSet();
export function plain(v, deep = 0) {
  if (typeof v === 'number') return n3(v);
  if (typeof v === 'string') return v;
  if (typeof v === 'function') return 'ƒ';
  if (v === null || typeof v !== 'object') return String(v);
  if (spies.has(v)) return spies.get(v);
  if (v.isVector3) return `(${[v.x, v.y, v.z].map(n3)})`;
  if (v.isCamera) return `눈(${v.position.toArray().map(n3)} ${v.quaternion.toArray().map(n => n.toFixed(3))} ${n3(v.fov ?? v.top)} ${n3(v.aspect ?? v.right)} 층${v.layers.mask} ${Object.keys(v.userData).filter(k => v.userData[k])})`;
  if (v instanceof AbortSignal) return '신호' + (v.aborted ? '끊김' : '');
  if (v instanceof Promise) return '약속';
  if (v instanceof Error) return '오류 ' + v.message;
  if (v.tag) return `<${v.tag}${v.id && '#' + v.id}>`;
  if (v.isScene || v instanceof EventTarget) return v.constructor.name;
  if (deep > 3) return '…';
  if (Array.isArray(v)) return `[${v.slice(0, 12).map(one => plain(one, deep + 1))}]`;
  return `{${Object.keys(v).slice(0, 14).map(k => k + ':' + plain(v[k], deep + 1))}}`;
}
export const say = (name, ...args) => { said.push(name + '(' + args.map(one => plain(one)).join(' ') + ')'); };
/** 정해 두지 않은 것을 부르면 적기만 하는 물건. */
export function spy(name, own = {}) {
  const made = new Map();
  const it = new Proxy(own, { get(target, key) {
    if (key === 'then' || typeof key === 'symbol') return undefined;
    if (Reflect.has(target, key) && typeof target[key] !== 'function') return target[key];
    if (!made.has(key)) made.set(key, (...args) => {
      say(name + '.' + key, ...args);
      const left = faults.get(name + '.' + key);
      if (left) { faults.set(name + '.' + key, left - 1); throw new Error(name + '.' + key + ' 고장'); }
      return target[key]?.apply(target, args);
    });
    return made.get(key);
  } });
  spies.set(it, name);
  return it;
}
export const wait = (ms, value) => new Promise(done => { setTimeout(() => done(value), ms); });

class Element extends EventTarget {
  heard = 0; style = {}; dataset = {}; children = []; clientWidth = 1280; clientHeight = 720; ownerDocument = this; hidden = false;
  addEventListener(type, run, options) { this.heard++; super.addEventListener(type, run, options); }
  removeEventListener(type, run, options) { this.heard--; super.removeEventListener(type, run, options); }
  getRootNode() { return this; } setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return true; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight }; }
  setAttribute() {} append(one) { this.children.push(one); } remove() { say('캔버스 치움'); } getContext() { return gl; } querySelector() { return null; }
  /** 첫 화면의 구도 사이를 가리는 막. 덮고 걷는 것은 CSS가 한다. */
  createElement() { return { dataset: {}, setAttribute() {}, remove() {} }; }
}
export const lost = { on: false };
const gl = new Proxy({ polls: 0 }, { get(target, key) {
  if (key === 'isContextLost') return () => lost.on;
  if (key === 'fenceSync') return () => { target.polls = 0; return {}; };
  if (key === 'clientWaitSync') return () => ++target.polls > 2 ? 'ALREADY_SIGNALED' : 'TIMEOUT_EXPIRED';
  return typeof key === 'string' && /^[A-Z_\d]+$/.test(key) ? key : () => null;
} });
class Renderer {
  constructor({ canvas, ...rest }) { say('렌더러', rest); this.domElement = canvas; }
  shadowMap = { needsUpdate: false }; debug = {}; info = { render: {}, memory: {}, update() {} }; size = new THREE.Vector2(300, 150); target = null;
  getContext() { return gl; } getRenderTarget() { return this.target; } setRenderTarget(target) { this.target = target; say('그릴 곳', target); }
  getSize(out) { return out.copy(this.size); } setSize(x, y, style) { this.size.set(x, y); say('크기', x, y, style); } setPixelRatio(ratio) { say('화소', ratio); }
  compile(object, camera) { say('조명 모음', camera); } dispose() { say('렌더러 놓음'); if (faults.delete('렌더러 놓음')) throw new Error('렌더러 놓음 고장'); } forceContextLoss() { say('연결 끊음'); }
}

const kit = globalThis.mapPageKit = { THREE, Renderer, Element, say, spy, wait, clock };
const make = lines => 'data:text/javascript,' + encodeURIComponent(`const kit = globalThis.mapPageKit; ${lines}`);
const pass = name => `(...args) => kit.${name}(...args)`;
const stubs = {
  three: make(`export * from ${JSON.stringify(import.meta.resolve('three'))}; export const WebGLRenderer = kit.Renderer; export const createCanvasElement = () => kit.canvas = new kit.Element();`),
  pack: make(`export const readFormats = () => kit.say('그림 형식'); export const closePackWorkers = () => {};`),
  frame: make(`export const shareFrame = () => { kit.say('공용 값'); return { dispose() {} }; };`),
  beacon: make(`export const makeBeacon = () => kit.spy('표지');`),
  markers: make(`export const makeMarkers = (stage, places) => { kit.say('핀', places.map(p => p.id)); return kit.spy('핀'); };`),
  signs: make(`export const makeSigns = () => kit.spy('마크');`),
  line: make(`export const makeRouteLine = () => kit.spy('길');`),
  measure: make(`export const measureRendering = (stage, renderer, name) => { kit.say('측정', name); return kit.spy('측정'); };`),
  scene: make(`export const buildScene = ${pass('buildScene')};`),
  tiles: make(`export const buildTileWorld = ${pass('buildTileWorld')};`),
  plan: make(`export const emptyPools = () => {}; export const closePlanWorker = () => kit.say('평면도 일꾼 닫음'); export const planHelper = () => { let on = false; return next => { if (next !== on) kit.say('평면도를 둘이 그림', on = next); }; };`),
  ring: make(`export const withRing = (data, ring) => ({ ring });`),
  editor: make(`export const startEditorBridge = ${pass('editor')};`),
  allowed: make(`export const skyAdsEnabled = () => kit.ads;`),
  ads: make(`export const prepareAds = ${pass('prepareAds')};`),
  units: make(`export const prepareUnits = start => { kit.say('유닛 준비', start); return kit.spy('유닛'); };`),
  battle: make(`export const openBattle = ${pass('openBattle')};`),
  operation: make(`export const origin = undefined;`),
};
const swaps = [['three', 'three'], ['/pictures/pack.js', 'pack'], ['/frame-values.js', 'frame'], ['/beacon.js', 'beacon'], ['/markers.js', 'markers'], ['/signs.js', 'signs'], ['/route-line.js', 'line'], ['/render-measure.js', 'measure'], ['/scene.js', 'scene'],
  ['/tile-world.js', 'tiles'], ['/plan-textures.js', 'plan'], ['/load-scene.js', 'ring'], ['/editor-bridge.js', 'editor'], ['/ads/enabled.js', 'allowed'], ['/ads/index.js', 'ads'], ['/unit-preparation.js', 'units'], ['/operation.js', 'operation']];
const mine = /\/(?:world-real\/map|battle\/on-map)(?:\.js|\/)/;
registerHooks({
  resolve(id, context, next) {
    if (mine.test(context.parentURL ?? '')) {
      if (/(?:battle|\.\.)\/index\.js$/.test(id) && !id.includes('ads')) return { shortCircuit: true, url: stubs.battle };
      for (const [end, name] of swaps) if (id === end || end.startsWith('/') && ('/' + id).endsWith(end)) return { shortCircuit: true, url: stubs[name] };
    }
    return next(id, context);
  },
  load(url, context, next) {
    if (!mine.test(url)) return next(url, context);
    return { shortCircuit: true, format: 'module', source: readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.BASE_URL', '"/"'.padEnd(24)) };
  },
});

export const page = { kit, window: new Element(), observers: [], search: '' };
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(done => setImmediate(done)); };
/** 화면 한 장. 때가 된 일과 다음 그림을 부르고, 뒤따르는 약속을 모두 흘려보낸다. */
export async function tick(gap = 16) {
  clock.now += gap;
  for (const [id, { at, run }] of [...clock.timers].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])) if (at <= clock.now && clock.timers.delete(id)) run();
  const due = [...clock.frames]; clock.frames.clear();
  for (const [, run] of due) try { run(clock.now); } catch (error) { say('프레임 오류', error); }
  await flush();
}
export async function until(work, most = 500) {
  let end; Promise.resolve(work).then(value => { end = '끝 ' + plain(value).slice(0, 60); }, error => { end = '실패 ' + error?.message; if (process.env.MAP_PAGE_WHY) process.stderr.write(error?.stack + '\n'); });
  await flush();
  let count = 0; for (; end === undefined && count < most; count++) await tick();
  return `${end ?? '안 끝남'} ${count}장`;
}
/** 브라우저가 주는 것을 무대의 것으로 바꾸고, 되돌리는 함수를 돌려준다. */
export function openPage() {
  const { window } = page, kept = {}, own = {
    document: window, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1.5, screen: { width: 1280, height: 720 },
    matchMedia: query => ({ matches: /reduced-motion/.test(query) && Boolean(page.reduced) }),
    addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window), dispatchEvent: window.dispatchEvent.bind(window),
    requestAnimationFrame: run => { clock.frames.set(++clock.id, run); return clock.id; }, cancelAnimationFrame: id => { clock.frames.delete(id); },
    setTimeout: (run, ms = 0) => { clock.timers.set(++clock.id, { at: clock.now + ms, run }); return clock.id; }, clearTimeout: id => { clock.timers.delete(id); },
    ResizeObserver: class { constructor(run) { this.run = run; } observe() { page.observers.push(this.run); } unobserve() {} disconnect() { page.observers.splice(page.observers.indexOf(this.run), 1); } },
    location: { get search() { return page.search; } }, window: globalThis,
    CustomEvent: class extends Event { constructor(type, init) { super(type); this.detail = init?.detail; } },
  };
  for (const name of Object.keys(own)) { kept[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value: own[name], configurable: true, writable: true }); }
  const { now, mark } = performance, { error } = console;
  // Node 의 경고문에는 프로세스 번호가 들어 돌릴 때마다 다르다.
  process.removeAllListeners('warning');
  performance.now = () => clock.now; performance.mark = (name, more) => { say('표시 ' + name, more?.detail ?? ''); }; console.error = failed => say('기록된 오류', failed);
  return () => { for (const name of Object.keys(own)) if (kept[name]) Object.defineProperty(globalThis, name, kept[name]); else delete globalThis[name]; delete performance.now; performance.now = now; performance.mark = mark; console.error = error; };
}
