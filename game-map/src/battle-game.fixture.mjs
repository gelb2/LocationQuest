// 시험에서 게임의 프레임 코드(game-mode/src/frame.js)를 그대로 돌리는 준비. 화면, 소리, 캔버스 그림만 대신한다.
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const data = source => 'data:text/javascript,' + encodeURIComponent(source), three = import.meta.resolve('three');
const stubs = {
  '/scene.js': data(`import * as T from '${three}';
    export const scene = new T.Scene(), camera = new T.PerspectiveCamera(44, 16 / 9, .2, 900), sun = new T.DirectionalLight(), hemi = new T.HemisphereLight();
    export const canvas = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }), addEventListener: (type, run) => addEventListener('canvas ' + type, run) }, renderer = { domElement: canvas, capabilities: { getMaxAnisotropy: () => 1 }, setSize() {} };`),
  '/audio/index.js': data(`export const AUDITION = []; export const audio = new Proxy({ lib: {} }, { get: (own, name) => own[name] ??= () => { globalThis.heard?.(name); } });`),
};
const element = () => new Proxy(function () {}, {
  get: (own, key) => key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : own[key] ??= element(),
  set: (own, key, value) => { own[key] = value; return true; },
  apply: element, has: () => true,
});
const brush = () => new Proxy({
  getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
}, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })), set: () => true });

/** 게임 모듈을 읽는다. `search` 는 주소의 물음표 뒤다. `send` 는 창·문서·캔버스(`canvas pointerdown`)에 건 알림을 부른다. */
export async function loadGame(search = '?battle&seed=7') {
  const page = element(), ids = {}, heard = {};
  const addEventListener = (type, run) => { (heard[type] ??= []).push(run); };
  page.getElementById = id => ids[id] ??= element();
  page.addEventListener = addEventListener;
  page.body.hasAttribute = () => false;
  page.querySelectorAll = () => [];
  page.createElement = () => Object.assign(element(), { width: 64, height: 64, getContext: brush });
  Object.assign(globalThis, { location: { search, href: 'http://localhost/' + search }, document: page, window: globalThis, addEventListener, requestAnimationFrame() {}, innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  const hook = registerHooks({ resolve(id, context, next) {
    const from = context.parentURL ?? '';
    if (/\/game-mode\/|battle-game\.fixture|\/src\/battle\//.test(from)) for (const [end, url] of Object.entries(stubs)) if (id.endsWith(end)) return { shortCircuit: true, url };
    return next(id, context);
  }, load(url, context, next) {
    if (!url.endsWith('/enemies/units/index.js')) return next(url, context);
    // 묶음 도구가 펼치는 import.meta.glob 자리에 같은 파일들을 넣는다.
    const files = Object.fromEntries(readdirSync(new URL('.', url)).filter(name => name.endsWith('.json')).map(name => ['./' + name, JSON.parse(readFileSync(new URL(name, url)))]));
    return { shortCircuit: true, format: 'module', source: readFileSync(new URL(url), 'utf8').replace(/import\.meta\.glob\([^)]*\)/, () => JSON.stringify(files)) };
  } });
  const mode = path => import('../../game-mode/src/' + path);
  let releaseEnemySession;
  try {
    await mode('frame.js');
    const { openEnemySession } = await mode('field/enemy-session.js');
    releaseEnemySession = openEnemySession();
    const game = Object.assign({}, ...await Promise.all(['frame.js', 'field/hook.js', 'late.js', 'scene.js', 'tank/hull.js', 'tank/steering.js', 'tank/modules.js', 'enemies/assets.js', 'enemies/meshes.js', 'enemies/jets.js', 'enemies/jet-art.js', 'enemies/combat.js', 'field/secondary.js', 'effects/spawn.js', 'effects/update.js', 'weapons/guns.js', 'weapons/projectile-pool.js', 'enemies/wrecks.js', 'world/buildings.js'].map(mode)));
    let closed = false;
    const closeEnemySession = () => { if (closed) return; closed = true; releaseEnemySession(); };
    return { game, mode, closeEnemySession, done: () => hook.deregister(), send: (type, event = {}) => { for (const run of heard[type] ?? []) run(event); } };
  } catch (error) {
    try { releaseEnemySession?.(); } finally { hook.deregister(); }
    throw error;
  }
}
