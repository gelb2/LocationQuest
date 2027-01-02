// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 전투를 여는 진짜 조립(game-map/src/battle/index.js 의 openBattle)을 node 에서 끝까지 부른다. 문서·그림판·소리·렌더러만 대역이고 전투의 모듈은 모두 진짜다.
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { strikes } from '../../game-map/src/battle/breach.js';

const src = new URL('../../game-map/src/', import.meta.url), js = text => ({ shortCircuit: true, format: 'module', source: text });
/** 무엇을 물어도 답하는 대역. 부르면 다시 대역을 준다. */
export const stands = new WeakSet(), any = own => { const made = new Proxy(Object.assign(function () {}, own), {
  get: (it, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : key === Symbol.iterator ? function* () {} : key === 'length' ? 0 : key in it && key !== 'name' ? it[key] : it[key] = any(),
  set: (it, key, value) => { const own = Object.getOwnPropertyDescriptor(it, key); if (!own || own.configurable) Object.defineProperty(it, key, { value, writable: true, configurable: true, enumerable: true }); else it[key] = value; return true; },
  apply: () => any(), construct: () => any(), has: () => true,
}); stands.add(made); return made; };
const picture = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
const brush = canvas => new Proxy({ canvas, getImageData: (x, y, w, h) => picture(w, h), createImageData: picture, measureText: text => ({ width: text.length * 8 }) }, { get: (own, key) => own[key] ?? (() => any()), set: (own, key, value) => { own[key] = value; return true; } });

registerHooks({
  resolve(id, context, next) {
    const from = context.parentURL ?? '', near = /\/game-(?:mode|map)\//.test(from);
    if (near && /\/scene\.js$/.test(id) && from.includes('/game-mode/src/')) return next(new URL('battle/scene.js', src).href, context);
    if (/\/compat\/three\.js$/.test(id) && from.includes('/game-mode/src/')) return next(new URL('render/three.js', src).href, context);
    if (id === '../cheat/index.js' && from.endsWith('/battle/index.js')) return { shortCircuit: true, url: new URL('cheat.mjs', import.meta.url).href };
    if (near && /\.css$/.test(id)) return { shortCircuit: true, url: 'data:text/javascript,' };
    if (near && id.endsWith('?raw')) return { shortCircuit: true, url: new URL(id, from).href };
    return next(id, context);
  },
  load(url, context, next) {
    if (url.endsWith('?raw')) return js('export default ' + JSON.stringify(readFileSync(new URL(url.slice(0, -4)), 'utf8')));
    if (!/\/game-(?:mode|map)\/src\/.*\.js$/.test(url)) return next(url, context);
    const text = readFileSync(new URL(url), 'utf8');
    if (!text.includes('import.meta.')) return next(url, context);
    return js(text.replaceAll('import.meta.env.BASE_URL', '"/game-map/"').replaceAll(/import\.meta\.env\.\w+/g, 'false').replace(/import\.meta\.glob\('\.\/\*\.json'[^)]*\)/g, () => JSON.stringify(Object.fromEntries(readdirSync(new URL('.', url)).filter(name => name.endsWith('.json')).map(name => ['./' + name, JSON.parse(readFileSync(new URL(name, url)))])))));
  },
});

/** 소리는 내지 않는다. 잡음 버퍼는 진짜 배열에 적게 한다. */
function Sound() {
  return any({ sampleRate: 48000, currentTime: 0, state: 'running', resume: async () => {}, addEventListener() {}, createBuffer: (channels, length, rate) => ({ length, duration: length / rate, getChannelData: () => new Float32Array(length), copyToChannel() {} }) });
}
export function openPage(address) {
  const location = new URL(address, 'https://quest.test/game-map/index.html');
  function some(selector, from) {
    const size = selector === '#battle-main b' || selector === '.pad-arc' ? 3 : 4;
    const length = from === '.breach-keys' && selector === 'button' ? strikes.length : size;
    return Array.from({ length }, () => make('i'));
  }
  const ids = {}, make = (tag, from) => any({ tagName: tag, width: 64, height: 64, children: [], append(...made) { this.children.push(...made); }, dataset: {}, getContext() { return brush(this); }, addEventListener() {}, removeEventListener() {}, querySelectorAll: selector => some(selector, from), querySelector: selector => make('i', selector), getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  const page = any({ body: make('body'), documentElement: make('html'), createElement: make, getElementById: id => ids[id] ??= make('div'), querySelectorAll: some, querySelector: selector => make('div', selector), addEventListener() {}, removeEventListener() {}, hidden: false });
  const kept = new Map(), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, String(value)); }, removeItem: key => { kept.delete(key); } };
  const set = values => { for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true }); };
  set({ location, document: page, window: globalThis, history: { state: null, replaceState() {} }, localStorage: store, sessionStorage: store,
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, screen: { width: 1280, height: 720 }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    OffscreenCanvas: class { constructor(width, height) { Object.assign(this, { width, height }); } getContext() { return brush(this); } }, Path2D: class { moveTo() {} lineTo() {} closePath() {} arc() {} rect() {} }, CustomEvent: Event,
    // 스레드의 파일은 돌리지 않는다. 로딩이 답을 기다리는 자르기 스레드는 열지 못했다고 알린다.
    Worker: class { constructor(url) { if (String(url).endsWith('/cut-worker.js')) queueMicrotask(() => this.onerror?.({})); } addEventListener() {} removeEventListener() {} postMessage() {} terminate() {} }, AudioContext: Sound, webkitAudioContext: Sound, Image: class { decode() { return Promise.resolve(); } },
    MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, fetch: async () => { throw new TypeError('끊김'); } });
  return { page, make };
}
