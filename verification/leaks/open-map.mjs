// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 실제 서울 자료로 진짜 조각 지도와 전투를 연다. 화면·소리·GPU만 대역이고, 통신은 파일에서 읽고 적 모형과 길은 진짜 작업 스레드가 만든다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Worker as Thread } from 'node:worker_threads';
import { any, openPage, THREE } from '../battle-open/open.mjs';

const root = new URL('../../', import.meta.url), src = new URL('game-map/src/', root), seoul = new URL('game-map/public/cities/seoul/', root);
const js = source => ({ shortCircuit: true, format: 'module', source });
const later = () => new Promise(done => setImmediate(done));

/** Vite가 풀어 주는 자료 목록을 파일에서 바로 적는다. */
function globbed(url) {
  return readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.BASE_URL', '"/game-map/"').replaceAll(/import\.meta\.env\.\w+/g, 'false')
    .replace(/import\.meta\.glob\('\.\/(.*?)\*\.json'[^)]*\)/g, (call, dir) => {
      const at = new URL('./' + dir, url), names = readdirSync(at).filter(name => name.endsWith('.json'));
      return `({${names.map(name => {
        const text = readFileSync(new URL(name, at), 'utf8');
        return `${JSON.stringify('./' + dir + name)}: ${/eager/.test(call) ? text : `() => Promise.resolve(${text})`}`;
      }).join(',')}})`;
    });
}
// 나중에 건 것이 먼저 불린다.
registerHooks({
  load(url, context, next) {
    if (/\/game-(map|mode)\/.*\.json$/.test(url)) return js('export default ' + readFileSync(new URL(url), 'utf8'));
    if (/\/src\/.*\.js$/.test(url) && readFileSync(new URL(url), 'utf8').includes('import.meta.glob(')) return js(globbed(url));
    return next(url, context);
  },
});

/** 지도 자료를 `game-map/public`에서 읽는다. */
export function serveFiles() {
  globalThis.fetch = async (url, { signal } = {}) => {
    signal?.throwIfAborted?.();
    await later();
    const path = decodeURIComponent(String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0]).replace(/^\/game-map\//, fileURLToPath(new URL('game-map/public/', root)));
    return existsSync(path) ? new Response(readFileSync(path)) : new Response('', { status: 404 });
  };
}

// 평면도와 그림 압축은 작업 스레드가 없는 기기의 길로 간다. 그쪽은 GPU가 있어야 값이 나온다.
const without = /plan-worker|pack-worker|picture-worker/;
class PageWorker {
  constructor(url) {
    if (without.test(String(url))) throw new Error('작업 스레드 없음');
    this.listeners = new Map();
    this.thread = new Thread(new URL('worker.mjs', import.meta.url), { workerData: { url: String(url), search: location.search } });
    this.thread.unref();
    this.thread.on('message', data => { this.onmessage?.({ data }); for (const work of this.listeners.get('message') ?? []) work({ data }); });
    this.thread.on('error', error => { console.error('작업 스레드 오류', String(url).split('/').pop(), error); process.exitCode = 1; this.onerror?.({ message: String(error), preventDefault() {} }); });
  }
  postMessage(data, transfer) { this.thread.postMessage(data, Array.isArray(transfer) ? transfer : transfer?.transfer ?? []); }
  terminate() { this.thread.terminate(); }
  addEventListener(kind, work) { this.listeners.set(kind, (this.listeners.get(kind) ?? new Set()).add(work)); }
  removeEventListener(kind, work) { this.listeners.get(kind)?.delete(work); }
}

/** `keep` 조각만 있는 서울 지도를 연다. `fights`가 거짓이면 탐색 모드의 지도다. `stand`는 렌더러 대역에 얹을 것이고 `gl`은 그 gl 대역에 얹을 것이다. `phone`이면 휴대폰으로 연다. */
export async function openMap({ keep, region, fights = true, stand, gl, phone = false }) {
  const { make } = openPage(`?city=seoul&view=3d&region=${region}${fights ? '&battle=1' : ''}&debug&seed=7`);
  if (phone) Object.assign(globalThis, { innerWidth: 844, innerHeight: 390, screen: { width: 844, height: 390 }, matchMedia: ask => ({ matches: /coarse/.test(ask), addEventListener() {}, removeEventListener() {} }) });
  // 대역은 무엇을 물어도 참으로 답한다. 전투 시험장 표시가 있으면 웨이브가 나오지 않는다.
  document.body.hasAttribute = () => false;
  Object.defineProperty(globalThis, 'Worker', { value: PageWorker, configurable: true, writable: true });
  globalThis.__LQ_CHEAT__ = false;
  serveFiles();
  const sharp = createRequire(import.meta.url)('sharp');
  globalThis.createImageBitmap = async from => {
    const { width, height } = from.arrayBuffer ? await sharp(Buffer.from(await from.arrayBuffer())).metadata() : from;
    return { width, height, close() {} };
  };
  const module = path => import(new URL(path, src));
  const [{ buildTileWorld }, { cityFor }, { sceneLifetime }, { hooks }] = await Promise.all(['world-real/tile-world.js', 'mapped/city.js', 'webgl-resources.js', 'battle/hooks.js'].map(module));
  const index = JSON.parse(readFileSync(new URL('tiles/index.json', seoul))), city = cityFor(new URLSearchParams('city=seoul'));
  index.tiles = Object.fromEntries(keep.map(id => [id, index.tiles[id]]));
  const page = any(gl);
  const renderer = any({
    domElement: make('canvas'), coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, properties: { has: () => false, get: () => ({}) },
    info: { render: {}, memory: {}, programs: [] }, shadowMap: { needsUpdate: false }, capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 8192 },
    getRenderTarget: () => null, setRenderTarget() {}, render() {}, compile() {}, getClearColor: color => color, compileAsync: async () => {},
    getPixelRatio: () => 1, initTexture() {}, copyTextureToTexture() {}, extensions: { has: () => true }, ...stand, ...gl && { getContext: () => page },
  });
  const base = '/game-map/cities/seoul/', tiles = { index, region, base, start: [0, 0, 0], city, battle: fights, battleReady: fights };
  const world = await buildTileWorld(renderer, tiles, { lifetime: sceneLifetime(), signal: new AbortController().signal, time: 'day', guest: fights ? Promise.resolve(hooks) : undefined });
  const camera = new THREE.PerspectiveCamera(60, 1.6, .1, 5000), at = new THREE.Vector3();
  let seconds = 1;
  /** 조각의 가운데로 옮겨, 그 조각이 다 서고 앞 조각이 떠날 때까지 프레임을 돌린다. */
  async function stay(id) {
    const [x, z] = world.frame.middle(id);
    at.set(x, 10, z);
    camera.position.set(x, 55, z + 60);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let calm = 0, frames = 0; calm < 40; frames++) {
      if (frames > 6000) throw new Error(`조각 ${id}이 6,000프레임 안에 서지 않았습니다.`);
      seconds += 1 / 60;
      world.update(seconds, camera, false, at, false, fights ? { steady: camera, tank: at } : undefined);
      world.grow(performance.now() + 30);
      await later();
      calm = world.growingTiles ? 0 : calm + 1;
    }
    return [x, z];
  }
  /** 이 지도 위에 전투를 연다. */
  async function openBattle(start) {
    const [{ prepareUnits }, battle] = await Promise.all(['battle/unit-preparation.js', 'battle/index.js'].map(module));
    const light = { sun: { turn: 0, intensity: 9, position: [1, 2, 1] } };
    const made = await battle.openBattle({
      renderer, world, sun: new THREE.DirectionalLight(), tiles: { ...tiles, battle: false }, start, models: prepareUnits(start, renderer, () => {}),
      flight: true, prepare: async work => work?.(), initialLight: light,
    });
    await made.prepareGpu();
    made.opened(false);
    return made;
  }
  return { world, hooks, module, stay, openBattle, renderer };
}
