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

/** 작업 스레드와 그림 읽기의 답을 받는 차례. 정하지 않으면 오는 대로 받는다. 장면 검사는 draw-rules/steady.mjs 를 넣어 늘 같은 차례로 받는다. */
let order = { job: () => ({ answer: work => work(), done() {}, drop() {} }), touch() {}, settle: later };
/** 지금까지 읽은 지도 자료(저장소에서 본 자리). 찾았는데 없던 것도 적는다. */
export const served = new Set();
/** 지도 자료를 `game-map/public`에서 읽는다. */
export function serveFiles() {
  globalThis.fetch = async (url, { signal } = {}) => {
    signal?.throwIfAborted?.();
    order.touch();
    await later();
    const path = decodeURIComponent(String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0]).replace(/^\/game-map\//, fileURLToPath(new URL('game-map/public/', root)));
    served.add(path.replace(fileURLToPath(root), ''));
    return existsSync(path) ? new Response(readFileSync(path)) : new Response('', { status: 404 });
  };
}

// 평면도와 그림 압축은 작업 스레드가 없는 기기의 길로 간다. 그쪽은 GPU가 있어야 값이 나온다.
const without = /plan-worker|pack-worker|picture-worker/;
let opened = 0, unpainted = false, slow = 0;
class PageWorker {
  constructor(url) {
    if (without.test(String(url))) throw new Error('작업 스레드 없음');
    this.listeners = new Map();
    this.thread = new Thread(new URL('worker.mjs', import.meta.url), { workerData: { url: String(url), search: location.search, seed: ++opened, blank: unpainted, lag: slow }, resourceLimits: unpainted ? { maxYoungGenerationSizeMb: 8 } : undefined });
    // 스레드는 여는 일과 맡은 일을 마칠 때마다 다 했다고 알린다. 그 사이에 보낸 답은 그 일의 것이다.
    this.jobs = [order.job(this)];
    this.thread.unref();
    this.thread.on('message', data => {
      if (data?.finished) { this.jobs.shift()?.done(); return; }
      (this.jobs[0] ?? { answer: work => work() }).answer(() => { if (this.closed) return; this.onmessage?.({ data }); for (const work of this.listeners.get('message') ?? []) work({ data }); });
    });
    this.thread.on('error', error => { console.error('작업 스레드 오류', String(url).split('/').pop(), error); process.exitCode = 1; this.drop(); this.onerror?.({ message: String(error), preventDefault() {} }); });
  }
  drop() { for (const job of this.jobs.splice(0)) job.drop(); }
  postMessage(data, transfer) { this.jobs.push(order.job(this)); this.thread.postMessage(data, Array.isArray(transfer) ? transfer : transfer?.transfer ?? []); }
  terminate() { this.drop(); this.closed = true; this.thread.terminate(); }
  addEventListener(kind, work) { this.listeners.set(kind, (this.listeners.get(kind) ?? new Set()).add(work)); }
  removeEventListener(kind, work) { this.listeners.get(kind)?.delete(work); }
}

/** `keep` 조각만 있는 서울 지도를 연다. `fights`가 거짓이면 탐색 모드의 지도이고, `both`면 탐색으로 연 뒤 그 지도 위에 전투를 여는 운영의 차례다.
 * `stand`는 렌더러 대역에 얹을 것이고 `gl`은 그 gl 대역에 얹을 것이다. `screen`은 화면의 크기와 손가락 화면인지({ width, height, touch })이고 `picture`는 실제로 그리는 그림의 가로와 세로 화소다.
 * `order`는 작업 스레드의 답을 받는 차례를 정하는 것이다(draw-rules/steady.mjs). `blank`면 유닛의 그림을 칠하지 않고 크기만 맞춘 빈 그림을 준다. `lag`를 주면 작업 스레드가 일마다 그보다 짧은 무작위 시간(ms)을 쉬고 답한다. 답이 늦고 빠른 것이 결과를 바꾸는지 보는 시험이 쓴다. */
export async function openMap({ keep, region, fights = true, both = false, stand, gl, screen, picture = [1280, 720], order: given, blank = false, lag = 0 }) {
  if (given) order = given;
  unpainted = blank; slow = lag;
  const { make } = openPage(`?city=seoul&view=3d&region=${region}${fights && !both ? '&battle=1' : ''}&debug&seed=7`);
  if (screen) Object.assign(globalThis, { innerWidth: screen.width, innerHeight: screen.height, screen, matchMedia: ask => ({ matches: /coarse/.test(ask) === screen.touch && /pointer/.test(ask), addEventListener() {}, removeEventListener() {} }) });
  // 건카메라의 칸은 휴대폰 84, 데스크톱 168 화소다. 브라우저처럼 붙이자마자 자리를 한 번 재게 한다.
  const box = (left, top, width, height) => () => ({ left, top, width, height, right: left + width, bottom: top + height }), side = screen?.touch ? 84 : 168, gunView = document.getElementById('battle-cam');
  gunView.getBoundingClientRect = box(innerWidth - side - 24, 24, side, side);
  globalThis.ResizeObserver = class { constructor(work) { this.work = work; } observe(element) { if (element === gunView) queueMicrotask(() => this.work([])); } unobserve() {} disconnect() {} };
  // 보이는 탭이고 창을 쓰고 있다. 하늘 광고는 그때만 뜬다.
  Object.assign(document, { visibilityState: 'visible', hasFocus: () => true });
  // 대역은 무엇을 물어도 참으로 답한다. 전투 시험장 표시가 있으면 웨이브가 나오지 않는다.
  document.body.hasAttribute = () => false;
  Object.defineProperty(globalThis, 'Worker', { value: PageWorker, configurable: true, writable: true });
  globalThis.__LQ_CHEAT__ = false;
  serveFiles();
  const sharp = createRequire(import.meta.url)('sharp');
  globalThis.createImageBitmap = async from => {
    if (!from.arrayBuffer) return { width: from.width, height: from.height, close() {} };
    const read = sharp(Buffer.from(await from.arrayBuffer())).metadata(), job = order.job(sharp), made = new Promise(done => job.answer(async () => { const { width, height } = await read; done({ width, height, close() {} }); }));
    read.finally(job.done);
    return made;
  };
  const module = path => import(new URL(path, src));
  const [{ buildTileWorld }, { cityFor }, { sceneLifetime }, { hooks }] = await Promise.all(['world-real/tile-world.js', 'mapped/city.js', 'webgl-resources.js', 'battle/hooks.js'].map(module));
  served.add('game-map/public/cities/seoul/tiles/index.json');
  const index = JSON.parse(readFileSync(new URL('tiles/index.json', seoul))), city = cityFor(new URLSearchParams('city=seoul'));
  index.tiles = Object.fromEntries(keep.map(id => [id, index.tiles[id]]));
  const page = any(gl), [width, height] = picture, sized = size => size.set(width, height);
  const renderer = any({
    domElement: Object.assign(make('canvas'), { width, height, getBoundingClientRect: box(0, 0, innerWidth, innerHeight) }), getSize: sized, getDrawingBufferSize: sized, coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, properties: { has: () => false, get: () => ({}) },
    info: { render: {}, memory: {}, programs: [] }, shadowMap: { needsUpdate: false }, capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 8192 },
    getRenderTarget: () => null, setRenderTarget() {}, render() {}, compile() {}, getClearColor: color => color, compileAsync: async () => {},
    getPixelRatio: () => 1, initTexture() {}, copyTextureToTexture() {}, extensions: { has: () => true }, ...stand, ...gl && { getContext: () => page },
  });
  const base = '/game-map/cities/seoul/', tiles = { index, region, base, start: [0, 0, 0], city, battle: fights && !both, battleReady: fights };
  const world = await buildTileWorld(renderer, tiles, { lifetime: sceneLifetime(), signal: new AbortController().signal, time: 'day', guest: fights ? Promise.resolve(hooks) : undefined });
  const camera = new THREE.PerspectiveCamera(60, 1.6, .1, 5000), at = new THREE.Vector3();
  let seconds = 1;
  /** 조각의 가운데로 옮겨, 그 조각이 다 서고 앞 조각이 떠날 때까지 프레임을 돌린다. */
  async function stay(id, eye = camera) {
    const [x, z] = world.frame.middle(id);
    at.set(x, 10, z);
    camera.position.set(x, 55, z + 60);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let calm = 0, frames = 0; calm < 40; frames++) {
      if (frames > 6000) throw new Error(`조각 ${id}이 6,000프레임 안에 서지 않았습니다.`);
      seconds += 1 / 60;
      world.update(seconds, eye, false, at, false, fights && !both ? { steady: camera, tank: at } : undefined);
      world.grow(performance.now() + 30);
      await order.settle();
      calm = world.growingTiles ? 0 : calm + 1;
    }
    return [x, z];
  }
  /** 조각이 아니라 한 구역을 통째로 짓는 지도(경기도 광주)를 연다. 새는 이 지도에만 있다. */
  async function openRegion(id) {
    const [{ loadMappedScene }, { buildScene }, { groundSampler }] = await Promise.all(['mapped/load-scene.js', 'world-real/scene.js', 'mapped/spatial.js'].map(module));
    const data = await loadMappedScene(`/game-map/data/${id}/`), ground = groundSampler(data.elevation);
    return { data, ground, world: await buildScene(renderer, data, { ground, lifetime: sceneLifetime(), signal: new AbortController().signal, time: 'day' }) };
  }
  /** 이 지도 위에 전투를 연다. */
  async function openBattle(start) {
    const [{ prepareUnits }, battle] = await Promise.all(['battle/unit-preparation.js', 'battle/index.js'].map(module));
    const light = { sun: { turn: 0, intensity: 9, position: [1, 2, 1] } };
    const made = await battle.openBattle({
      renderer, world, sun: both ? world.sun : new THREE.DirectionalLight(), tiles: { ...tiles, battle: false }, start, models: prepareUnits(start, renderer, () => {}),
      flight: true, prepare: async work => work?.(), initialLight: light,
    });
    await made.prepareGpu();
    made.opened(false);
    return made;
  }
  return { world, hooks, module, stay, openRegion, openBattle, renderer };
}
