// 정본: [오프닝](../../design/BATTLE-CANON.md#오프닝) · [서비스 화면](../../design/UI-CANON.md#서비스-화면) · [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { openingText } from './battle/opening/copy.js';
import { openingEffects } from './battle/opening/effects.js';
import { battleOpening } from './battle/opening/index.js';
import { openingParts } from './battle/opening/parts.js';
import { showAt } from './battle/opening/phases.js';
import { T_ARD_START, T_BBC_START, T_CNN_START, T_OVERRIDE } from './battle/opening/timeline.js';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

const threeStubUrl = 'data:text/javascript,' + encodeURIComponent(`
  const stub = () => ({});
  class Base { constructor() { this.children = []; this.userData = {}; this.layers = { set() {} }; } add() {} remove() {} dispose() {} clone() { return this; } }
  export const R11_EAC_Format = 1, RGBA_ASTC_4x4_Format = 2, LinearMipmapLinearFilter = 3, LinearFilter = 4, NearestFilter = 5, NearestMipmapNearestFilter = 6;
  export const SRGBColorSpace = 'srgb', NoColorSpace = '', DoubleSide = 2, FrontSide = 0, BackSide = 1;
  export const AddEquation = 100, CustomBlending = 5, NoBlending = 0, OneFactor = 201, OneMinusSrcAlphaFactor = 205, SrcAlphaFactor = 204;
  export const ClampToEdgeWrapping = 1001, RepeatWrapping = 1000, UnsignedByteType = 1009, HalfFloatType = 1016, FloatType = 1015, UnsignedIntType = 1012;
  export const RGBAFormat = 1023, RedFormat = 1028, RGFormat = 1030;
  export const MathUtils = { degToRad: d => d * Math.PI / 180, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) };
  export const DataUtils = { toHalfFloat: v => v };
  export class Color { constructor(v = 0) { this.v = v; } set() { return this; } setRGB() { return this; } multiplyScalar() { return this; } clone() { return new Color(this.v); } toArray() { return [0, 0, 0]; } }
  export class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
  export class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
    applyMatrix4() { return this; }
    setFromMatrixPosition() { return this; }
    clone() { return new Vector3(this.x, this.y, this.z); }
  }
  export class Quaternion { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } }
  export class Euler { constructor() { this.x = 0; this.y = 0; this.z = 0; } }
  export class Box2 {}
  export class Box3 {
    constructor() { this.min = new Vector3(); this.max = new Vector3(); }
    makeEmpty() { return this; } copy() { return this; } applyMatrix4() { return this; } union() { return this; }
    getCenter(out) { return out.set(0, 0, 0); } getSize(out) { return out.set(2, 2, 2); }
  }
  export class Sphere { constructor() { this.center = new Vector3(); this.radius = 0; } makeEmpty() { return this; } copy() { return this; } union() { return this; } }
  export class Matrix3 { constructor() { this.elements = new Float32Array(9); } }
  export class Matrix4 { constructor() { this.elements = new Float32Array(16); } copy() { return this; } makeTranslation() { return this; } multiplyMatrices() { return this; } invert() { return this; } }
  export class Frustum { setFromProjectionMatrix() { return this; } intersectsSphere() { return true; } }
  export class Plane {}
  export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.updateRanges = []; } }
  export class Float32BufferAttribute extends BufferAttribute {}
  export class InstancedBufferAttribute extends BufferAttribute {}
  export class BufferGeometry extends Base { setAttribute() { return this; } setIndex() { return this; } computeBoundingSphere() {} }
  export class InstancedBufferGeometry extends BufferGeometry { constructor() { super(); this.boundingSphere = new Sphere(); } }
  export class Group extends Base {}
  export class Scene extends Base {}
  export class OrthographicCamera extends Base {}
  export class PerspectiveCamera extends Base { constructor() { super(); this.position = new Vector3(); } updateProjectionMatrix() {} lookAt() {} }
  export class MeshBasicMaterial extends Base {}
  export class MeshStandardMaterial extends Base {}
  export class ShaderMaterial extends Base {}
  export class RawShaderMaterial extends Base {}
  export class WebGLRenderTarget extends Base {}
  export class CompressedTexture { constructor(mipmaps, width, height, format) { this.mipmaps = mipmaps; this.image = { width, height }; this.format = format; this.source = {}; this.userData = {}; } dispose() {} }
  export class DataTexture { constructor(data, width, height) { this.mipmaps = []; this.image = { data, width, height }; this.source = {}; this.userData = {}; } dispose() {} }
  export class CanvasTexture extends DataTexture {}
  export class DataArrayTexture extends DataTexture {}
  export class CompressedArrayTexture extends CompressedTexture {}
  export class DepthTexture extends DataTexture {}
  export class Mesh extends Base { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; this.matrix = new Matrix4(); this.matrixWorld = new Matrix4(); } }
  export class InstancedMesh extends Mesh {}
  export class FullScreenQuad extends Base {}
  export const mergeGeometries = stub, toCreasedNormals = stub;
`);

async function withThreeStub(fn) {
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === 'three' || id.startsWith('three/')) return { shortCircuit: true, url: threeStubUrl };
      return next(id, context);
    },
  });
  try { return await fn(); } finally { hook.deregister(); }
}

function makeElement(id = '') {
  const classes = new Set();
  let toggles = 0, removes = 0, text = '', html = '';
  const el = {
    id, className: '', style: {}, dataset: {},
    classList: {
      toggle(name, force) {
        toggles++;
        const on = force === undefined ? !classes.has(name) : Boolean(force);
        if (on) classes.add(name); else classes.delete(name);
        return on;
      },
      add(name) { classes.add(name); },
      remove(name) { removes++; classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    get textContent() { return text; },
    set textContent(value) { text = String(value); },
    get innerHTML() { return html; },
    set innerHTML(value) { html = String(value); },
    replaceChildren(...items) { text = items.map(item => typeof item === 'string' ? item : '').join(''); },
    querySelector: () => makeElement(),
    get toggles() { return toggles; },
    get removes() { return removes; },
  };
  return el;
}

test('오프닝 parts는 scaleX로 진행 막대를 그리고 같은 장면에서 중복 DOM 토글을 막는다', () => {
  const nodes = new Map();
  const marks = Array.from({ length: 12 }, () => {
    const label = makeElement('label');
    const mark = makeElement('mark');
    mark.querySelector = () => label;
    return mark;
  });
  const markers = makeElement('seoul-markers');
  markers.querySelectorAll = () => marks;
  nodes.set('#seoul-markers', markers);
  const root = {
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, makeElement(selector));
      return nodes.get(selector);
    },
  };
  const screen = openingParts(root, openingText('ko'), Array.from({ length: 10 }, (_, i) => ({ src: `img-${i}.jpg` })), false);
  screen.progress(0.5);
  const prog = nodes.get('#prog');
  assert.equal(prog.style.transform, 'scaleX(0.5000)');
  assert.equal(prog.style.width, undefined);

  const done = new Set();
  const playback = { screen, fx: { hit() {} }, sound: { beep() {}, speak() {} }, once(k, fn) { if (!done.has(k)) { done.add(k); fn(); } } };
  showAt(0.1, playback);
  const firstToggles = [...nodes.values()].reduce((sum, node) => sum + node.toggles, 0);
  const firstRemoves = marks.reduce((sum, mark) => sum + mark.removes, 0);
  for (let i = 0; i < 30; i++) showAt(0.2 + i * 0.016, playback);
  assert.equal([...nodes.values()].reduce((sum, node) => sum + node.toggles, 0), firstToggles);
  assert.equal(marks.reduce((sum, mark) => sum + mark.removes, 0), firstRemoves);

  screen.backdrop('pentagon', 0.25, 1.03, 1.11, 0);
  const pentagon = nodes.get('#bg-pentagon');
  assert.match(pentagon.style.transform, /translate3d\(/);
  const afterShot = pentagon.toggles;
  for (let i = 0; i < 20; i++) screen.backdrop('pentagon', 0.3 + i * 0.01, 1.03, 1.11, 0);
  assert.equal(pentagon.toggles, afterShot);
});

test('오프닝 effects는 같은 점 개수의 뉴스 도표를 중복 렌더링하지 않고 resize 시 무효화한다', () => {
  let chartClears = 0, fxClears = 0;
  const pen = onClear => ({
    clearRect() { onClear(); }, fillText() {}, save() {}, restore() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, closePath() {}, fill() {}, setLineDash() {},
  });
  const chart = { width: 286, height: 104, getContext: () => pen(() => chartClears++) };
  const canvas = { width: 1280, height: 720, getContext: () => pen(() => fxClears++), parentElement: { querySelector: () => chart } };
  const fx = openingEffects(canvas, true);
  fx.resize(1366, 1024, 0);
  fx.draw(T_CNN_START + 0.01);
  fx.draw(T_CNN_START + 0.02);
  fx.draw(T_CNN_START + 0.03);
  assert.equal(chartClears, 1, '같은 1점 구간에서는 도표를 한 번만 그린다');
  assert.equal(fxClears, 1, '동작 줄이기에서는 빈 효과 캔버스를 매 프레임 지우지 않는다');
  fx.resize(1024, 768, 0);
  fx.draw(T_CNN_START + 0.03);
  assert.equal(chartClears, 2, '크기가 바뀌면 도표를 다시 그린다');
  fx.draw(T_OVERRIDE + 0.5);
  const clearsDuringOverride = fxClears;
  fx.draw(T_BBC_START + 0.01);
  assert.equal(fxClears, clearsDuringOverride + 1, '중간 도표 뒤에는 효과 캔버스를 한 번 비운다');
  fx.draw(T_BBC_START + 0.02);
  assert.equal(fxClears, clearsDuringOverride + 1);
  assert.ok(T_ARD_START > T_CNN_START);
});

test('오프닝 sound는 readyState>0이면 재로딩하지 않고, 방송 음성을 순차 해독해 재투입 때 재사용한다', async t => {
  const folder = new URL('./battle/opening/', import.meta.url).href;
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL?.startsWith(folder) && id.endsWith('audio/context.js')) {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const gameAudioContext = () => globalThis.__testAudioCtx; export const musicAudioContext = () => null; export const reviveAudio = () => {};') };
      }
      if (context.parentURL?.startsWith(folder) && id.endsWith('audio/mix.js')) {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const mix = { music: 1, musicMute: false, sfxMute: false };') };
      }
      return next(id, context);
    },
  });
  const { openingSound } = await import('./battle/opening/sound.js').finally(() => hooks.deregister());
  let loads = 0, readyState = 0;
  const previous = { Audio: globalThis.Audio, URL: globalThis.URL, __testAudioCtx: globalThis.__testAudioCtx };
  t.after(() => Object.assign(globalThis, previous));
  const revoked = [];
  globalThis.URL = { createObjectURL: () => 'blob:test', revokeObjectURL: src => revoked.push(src) };
  globalThis.Audio = class {
    removeAttribute(name) { assert.equal(name, 'src'); }
    get readyState() { return readyState; }
    load() { loads++; readyState = 4; }
    play() { return Promise.resolve(); }
    pause() {}
  };
  let inflight = 0, maxInflight = 0, decodedCount = 0;
  const order = [];
  globalThis.__testAudioCtx = {
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
    createBufferSource: () => ({ connect() {}, start() {}, stop() {} }),
    async decodeAudioData(buf) {
      const label = new Uint8Array(buf)[0];
      order.push(label);
      inflight++;
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise(resolve => setImmediate(resolve));
      inflight--;
      decodedCount++;
      return { duration: 2, label };
    },
  };

  const sound = openingSound({
    music: new Blob(['m']),
    voices: { cnn: new Uint8Array([1]).buffer, cp24: new Uint8Array([2]).buffer, ard: new Uint8Array([3]).buffer, bbc: new Uint8Array([4]).buffer },
  });
  sound.wake();
  sound.wake();
  assert.equal(loads, 1, '이미 로드된 Blob 음원은 다시 load()하지 않는다');
  for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(maxInflight, 1, '네 방송 음성은 한 번에 하나씩 순서대로 해독한다');
  assert.deepEqual(order, [1, 2, 3, 4]);

  sound.begin();
  sound.end();
  sound.wake();
  sound.begin();
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(decodedCount, 4, '같은 AudioContext 재투입에서 음성을 다시 해독하지 않는다');
  assert.equal(loads, 1);
  sound.end();
  assert.deepEqual(revoked, [], '같은 문서에서는 소리를 다시 쓴다');
  sound.dispose();
  sound.dispose();
  sound.wake();
  sound.begin();
  assert.deepEqual(revoked, ['blob:test'], '문서를 떠날 때 한 번만 반환한다');
  assert.equal(loads, 2, '해제 후 다시 열지 않는다');
});

test('오프닝 show는 첫 투입 종료 뒤 wake()에서 standby를 다시 채워 재투입 클릭 시 DOM 생성을 피한다', async t => {
  const folder = new URL('./battle/opening/', import.meta.url).href;
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL?.startsWith(folder) && id === './opening.css') return { shortCircuit: true, url: 'data:text/javascript,export {}' };
      if (context.parentURL?.startsWith(folder) && id === '../../shared/copy/index.js') return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const language = () => "ko";') };
      if (context.parentURL?.startsWith(folder) && id === './sound.js') return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const openingSound = () => ({ wake() {}, begin() {}, end() {}, hold() {}, resume() {}, beep() {}, speak() {} });') };
      if (context.parentURL?.startsWith(folder) && id === './view.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`export function prepareOpeningView(pictures, tongue, still) {
            globalThis.__openingPrepareCalls++;
            const root = { lang: tongue, addEventListener() {}, removeEventListener() {}, querySelector: () => null };
            return { root, still, screen: { progress() {}, backdrop() {}, hud() {}, panel() {}, lost() {}, seoul() {}, ticker() {}, samaritan() {} }, fx: { draw() {}, hit() {} }, show() { globalThis.__openingShowCalls++; }, dispose() {} };
          }`),
        };
      }
      return next(id, context);
    },
  });
  const { openingShow } = await import('./battle/opening/show.js').finally(() => hooks.deregister());
  const previous = Object.fromEntries(['matchMedia', 'window', 'document', 'dispatchEvent', 'requestAnimationFrame', 'cancelAnimationFrame', '__openingPrepareCalls', '__openingShowCalls'].map(k => [k, globalThis[k]]));
  t.after(() => Object.assign(globalThis, previous));
  globalThis.__openingPrepareCalls = 0;
  globalThis.__openingShowCalls = 0;
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
  globalThis.dispatchEvent = () => {};
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  const show = openingShow({ pictures: [], files: {} });
  assert.equal(globalThis.__openingPrepareCalls, 1);
  show.begin();
  assert.equal(globalThis.__openingPrepareCalls, 1, '첫 투입은 미리 만든 standby를 쓴다');
  show.drop();
  show.wake();
  assert.equal(globalThis.__openingPrepareCalls, 2, '작전 화면을 다시 열 때 standby를 미리 채운다');
  show.begin();
  assert.equal(globalThis.__openingPrepareCalls, 2, '재투입 출발 클릭에서는 새로 만들지 않는다');
  assert.equal(globalThis.__openingShowCalls, 2);
  show.drop();
});

test('mapFrames는 오프닝 재생(calm) 중 둘레 성장과 타일 예열을 건너뛴다', async () => {
  await withThreeStub(async () => {
    const { mapFrames } = await import('./world-real/map/frames.js');
    let grew = 0, warmed = 0, drawn = 0;
    let calm = true;
    const frames = mapFrames({
      world: { grow() { grew++; return true; }, nextFlightTile() { return '0_0'; } },
      tiles: { flyover: true },
      cameras: { flying: false, camera: {}, update() {} },
      flight: { now: null, submitting: false },
      hover: { now: false },
      warm: { busy: false, tile() { warmed++; return Promise.resolve(); }, part() { warmed++; return Promise.resolve(); } },
      gate: { suspended: false, veiled: true, stale: false, behindMenu: false, mark() {} },
      light: { flowing: false },
      picture: { last: 0, settle() {}, draw() { drawn++; } },
      marks: {},
      mode: () => ({ calm }),
      reduced: false,
    });
    frames.frame(16);
    frames.frame(32);
    assert.deepEqual([grew, warmed, drawn], [0, 0, 0]);
    calm = false;
    frames.frame(48);
    assert.equal(grew, 1);
    assert.equal(warmed, 1);
  });
});

test('오프닝 뒤 tileStaging.stand와 view는 calm일 때 3ms 몫과 requestAnimationFrame 양보를 쓴다', async t => {
  await withThreeStub(async () => {
    const { tileStaging } = await import('./world-real/tile-staging.js');
    const size = 960, idOf = (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size);
    const frame = { size, at: idOf, middle: id => id.split('_').map(n => (Number(n) + .5) * size), around: (x, z) => [{ id: idOf(x, z) }] };
    const limits = [], tiles = new Map(), slots = Array.from({ length: 4 }, () => ({ tile: undefined }));
    const open = id => {
      const slot = slots.find(each => !each.tile);
      if (!slot) return false;
      const tile = { id, slot, offset: frame.middle(id), state: 'fetching', left: 3, planned: false };
      slot.tile = tile; tiles.set(id, tile); return true;
    };
    const close = tile => { tile.slot.tile = undefined; tiles.delete(tile.id); };
    const grow = until => { limits.push(until); for (const tile of tiles.values()) if (tile.left && !--tile.left) Object.assign(tile, { state: 'built', planned: true, terrainAt: () => 0, buildingAt: () => 0 }); };
    const staging = tileStaging({
      index: { tiles: new Proxy({}, { get: () => ({}) }) }, frame, tiles, slots, eye: { x: size / 2, z: size / 2 }, reach: 440, fetching: 4, direct: false,
      gaze: { inView: () => true, through: () => work => work() }, closed: () => false,
      ground: { open, close, grow, renew() {}, requestTile() {}, arrive() {}, queuePieces() {}, busy: tile => tile.left > 0, far() {}, details() {}, plans() {} },
    });
    t.mock.method(performance, 'now', () => 1000);
    const previousRaf = globalThis.requestAnimationFrame;
    let rafs = 0;
    globalThis.requestAnimationFrame = cb => { rafs++; setImmediate(cb); };
    t.after(() => { globalThis.requestAnimationFrame = previousRaf; });

    await staging.stand([size * 5.5, size * 5.5], () => {}, AbortSignal.timeout(1500), () => 'calm');
    assert.deepEqual(limits, [1003, 1003, 1003], 'calm에서는 stand가 3ms 몫만 쓴다');
    assert.equal(rafs, 3, 'calm에서는 stand가 requestAnimationFrame으로 양보한다');

    limits.length = 0; rafs = 0;
    await staging.view({}, { x: size / 2, z: size / 2 }, async work => work(), () => {}, { x: size / 2, z: size / 2 }, AbortSignal.timeout(1500), () => 'calm');
    assert.deepEqual(limits, [1003, 1003, 1003], 'calm에서는 view가 3ms 몫만 쓴다');
    assert.equal(rafs, 2, 'calm에서는 view가 다음 몫 전에 requestAnimationFrame으로 양보한다');
  });
});

test('재투입에서 starts.take가 같은 출발지를 이어받으면 stage.to가 prepareBattle과 staged를 중복 실행하지 않는다', async t => {
  await withThreeStub(async () => {
    const { battleStage } = await import('./battle/on-map/stage.js');
    const calls = [];
    const prepared = {
      camera: {}, target: {},
      position() { calls.push('position'); },
      deploy() { calls.push('deploy'); },
    };
    const previousDoc = globalThis.document;
    globalThis.document = Object.assign(new EventTarget(), { hidden: false });
    t.after(() => { globalThis.document = previousDoc; });

    const stage = battleStage({
      world: {
        prepareBattle() { calls.push('prepareBattle'); },
        prepareBattlePlans() { calls.push('prepareBattlePlans'); },
        settleBattle() { calls.push('settleBattle'); },
      },
      tiles: { shelf: undefined, battleReady: true },
      signal: undefined,
      prepare: work => work(),
      cameras: { state: {} },
      flight: { now: null },
      warm: {},
      veil() {},
      hold: fn => fn(),
      models: () => Promise.resolve(),
      session: { prepared, recall: () => false },
      spots: { planned: op => ({ at: op.origin.at, yaw: op.yaw }) },
      warmth: {
        behind: fn => fn(),
        covered: () => 'calm',
        staged() { calls.push('staged'); },
        load() { calls.push('load'); },
      },
      starts: { take: async () => true },
      rebuilt() { calls.push('rebuilt'); },
    });

    await stage.to(undefined, () => {}, { origin: { at: [10, 20] }, yaw: 0.5, fresh: false }, { calm: true });
    assert.deepEqual(calls, ['position', 'deploy', 'prepareBattlePlans', 'settleBattle']);
  });
});

test('SoundLibrary.prepareEffects는 완료 후 임시 OfflineAudioContext 캐시를 비운다', async t => {
  const kept = { location: globalThis.location, document: globalThis.document, fetch: globalThis.fetch, OfflineAudioContext: globalThis.OfflineAudioContext };
  t.after(() => Object.assign(globalThis, kept));
  globalThis.location = { origin: 'https://example.invalid' };
  globalThis.document = { createElement: () => ({ canPlayType: () => 'maybe' }) };
  let offlineCreated = 0;
  globalThis.OfflineAudioContext = class {
    constructor() { offlineCreated++; }
    async decodeAudioData() { return { duration: 1 }; }
  };
  globalThis.fetch = async url => url.endsWith('sounds.json')
    ? Response.json({ sounds: { Cannon: { files: [{ ogg: 'Cannon.ogg' }], touchRate: 22050 } } })
    : new Response('data');
  const lib = new SoundLibrary({ ctx: { decodeAudioData: async () => ({ duration: 1 }) }, master: {} });
  await lib.prepareEffects();
  assert.equal(lib._offline, undefined, '해독이 끝나면 임시 OfflineAudioContext 맵을 비운다');
  assert.ok(offlineCreated >= 0);
});

test('mapPreparation은 오프닝 재생(calm) 작업을 loadingQueue가 아닌 3ms calmQueue로 보낸다', async t => {
  await withThreeStub(async () => {
    const { mapPreparation } = await import('./world-real/map/preparation.js');
    let clock = 0;
    const rafs = [];
    const prevRaf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = cb => { rafs.push(cb); return rafs.length; };
    t.after(() => { globalThis.requestAnimationFrame = prevRaf; });
    t.mock.method(performance, 'now', () => clock);

    const prep = mapPreparation({ behindOperation: false, veiled: true }, () => ({ calm: true }), () => false);
    const ran = [];
    const a = prep.prepare(() => { ran.push('a'); clock += 4; });
    const b = prep.prepare(() => { ran.push('b'); clock += 4; });
    assert.equal(rafs.length, 1);
    rafs.shift()();
    await a;
    assert.deepEqual(ran, ['a'], 'calmQueue는 3ms를 넘기면 다음 작업(b)을 다음 프레임으로 넘긴다');
    assert.equal(rafs.length, 1);
    rafs.shift()();
    await b;
    assert.deepEqual(ran, ['a', 'b']);

    // 첫 화면 비행 대기 중(#boot 로딩 막이 캔버스를 가린 동안)에는 rAF 대신 coveredQueue(setTimeout 1ms)를 쓴다.
    const timers = [];
    t.mock.method(globalThis, 'setTimeout', fn => { timers.push(fn); return timers.length; });
    const bootPrep = mapPreparation({ behindOperation: false, veiled: false }, () => ({ calm: false, starting: false }), () => true);
    const queued = bootPrep.prepare(() => 'boot');
    assert.equal(timers.length, 1);
    assert.equal(rafs.length, 0);
    timers.shift()();
    assert.equal(await queued, 'boot');
  });
});

test('packPictures는 터치 기기에서 2MB 띠마다 비동기로 양보하며 압축을 lanes 수로 제한한다', async t => {
  const folder = new URL('./pictures/', import.meta.url).href;
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'three' || id.startsWith('three/')) return { shortCircuit: true, url: threeStubUrl };
      if (context.parentURL?.startsWith(folder) && id === '../world-real/picture-size.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent('export const touch = true; export const paper = canvas => canvas.getContext("2d");'),
        };
      }
      return next(id, context);
    },
  });
  const prevWorker = globalThis.Worker;
  let workerJobs = 0, workerInflight = 0, workerMaxInflight = 0;
  globalThis.Worker = class {
    postMessage(msg) {
      workerJobs++;
      workerInflight++;
      workerMaxInflight = Math.max(workerMaxInflight, workerInflight);
      setTimeout(() => {
        workerInflight--;
        this.onmessage?.({ data: { mipmaps: [{ data: new Uint8Array(16), width: msg.width, height: msg.height }] } });
      }, 2);
    }
    terminate() {}
  };
  t.after(() => { globalThis.Worker = prevWorker; });
  try {
    const pack = await import('./pictures/pack.js?touch-test=1');
    pack.readFormats({ extensions: { has: () => true } });
    let stripReads = 0, yielded = 0;
    const origSetTimeout = globalThis.setTimeout;
    t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
      if (ms === 0) yielded++;
      return origSetTimeout(fn, ms, ...args);
    });
    const makeTex = () => {
      const canvas = {
        width: 1024, height: 1024,
        getContext: () => ({
          getImageData(x, y, w, h) { stripReads++; return { data: new Uint8ClampedArray(w * h * 4) }; },
        }),
      };
      return { image: canvas, flipY: false, colorSpace: 'srgb', userData: {}, dispose() {} };
    };
    const textures = [makeTex(), makeTex(), makeTex(), makeTex()];
    await pack.packPictures(textures);
    assert.ok(stripReads >= 8, '1024x1024 4장은 2MB 띠로 나눠 읽는다');
    assert.ok(yielded >= 4, '띠 사이마다 이벤트 루프에 양보한다');
    assert.equal(workerJobs, 4);
    assert.ok(workerMaxInflight <= 2, '동시 압축 작업은 lanes(2)를 넘기지 않는다');
    assert.ok(textures.every(tex => tex.isCompressedTexture === true));
    const pending = [makeTex(), makeTex(), makeTex()];
    const closing = pack.packPictures(pending);
    pack.closePackWorkers();
    await closing;
    assert.equal(workerJobs, 4, '띠를 읽다 닫으면 남은 작업에서 작업자를 다시 열지 않는다');
    assert.ok(pending.every(tex => !tex.userData.packing));
  } finally { hooks.deregister(); }
});

test('openCards.shoot는 동시 진행 상한(maxActive)을 지키고 역순 읽기 완료와 close 해제를 처리한다', async () => {
  const cardsFolder = new URL('./cards/', import.meta.url).href;
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'three' || id.startsWith('three/')) return { shortCircuit: true, url: threeStubUrl };
      if (context.parentURL?.startsWith(cardsFolder) && id === '../pictures/pack.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const packsCards = () => false; export const packCards = async () => undefined;') };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === '../world-real/picture-size.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const touch = true;') };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './shoot.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const facing = () => {};
            export function openStudio() {
              return {
                resize() {},
                take() {
                  const p = globalThis.__cardTestTake();
                  return { read: p, at: () => [0, 0], small: () => [0, 0] };
                },
                close() {},
              };
            }
          `),
        };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './page.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const pageWidth = 4;
            export const columns = () => ({ full: false, take: () => ({ x: 0, y: 0 }) });
            export const lopsided = () => 1;
            export const cropCells = (_, asked) => asked.map(index => ({ index, x: 0, y: 0, w: 2, h: 2, u: 0, v: 0, near: [0, 1] }));
            export const shelve = () => 4;
            export const layPage = () => ({ color: new Uint8Array(64), surface: new Uint8Array(64), relief: new Uint8Array(16) });
          `),
        };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './paint.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const stride = 44;
            export const leans = () => 0;
            export const stages = () => 0;
            export const cardPaint = () => ({ dispose() {} });
            export const cardShape = () => ({ shape: { boundingSphere: { makeEmpty() {}, copy() {}, union() {} }, dispose() {} }, rows: { array: new Float32Array(44), updateRanges: [] } });
          `),
        };
      }
      return next(id, context);
    },
  });
  const reads = [];
  let maxTaken = 0;
  globalThis.__cardTestTake = () => {
    let resolve;
    const p = new Promise(r => { resolve = r; });
    reads.push(resolve);
    maxTaken = Math.max(maxTaken, reads.length);
    return p;
  };
  try {
    const { openCards } = await import('./cards/index.js?cap-test=1');
    const cleanups = [];
    const make = concurrency => openCards({
      concurrency,
      renderer: { initTexture() {}, copyTextureToTexture() {} },
      lifetime: { defer: fn => cleanups.push(fn) },
      rule: { cell: 32, rings: [[0, 4]] },
      size: [512, 512], capacity: 4, layer: 0, name: 'Impostor test', paint: {}, relief: false,
    });
    const shot = { meshes: [{ geometry: { boundingBox: {} }, matrixWorld: {} }], burnt: [{}], length: 8 };
    // 터치 기본값에서도 상한(2) 안에서 studio.take와 압축을 겹쳐 진행하고 역순 완료·close 해제를 처리한다.
    const phone = make();
    const jobs = Array.from({ length: 5 }, () => phone.shoot(shot));
    const tick = () => new Promise(resolve => setImmediate(resolve));
    for (let i = 0; i < 6; i++) await tick();
    assert.equal(reads.length, 2, '터치 기본값에서는 동시에 2개 조각까지만 studio.take를 연다');
    // 역순 완료(1번 먼저, 0번 나중)가 데드락 없이 동작한다.
    reads[1]();
    await jobs[1];
    for (let i = 0; i < 6; i++) await tick();
    assert.equal(reads.length, 3, '1개가 끝나면 대기하던 다음 1개가 진입한다');
    reads[0]();
    await jobs[0];
    // 남은 대기 작업은 close() 시 undefined로 즉시 해제된다.
    for (const fn of cleanups.toReversed()) fn();
    for (const finish of reads) finish();
    const settled = await Promise.all(jobs);
    assert.deepEqual(settled.slice(0, 2).sort(), [0, 1]);
    assert.ok(settled.slice(2).every(v => v === undefined));
    assert.ok(maxTaken <= 4);
  } finally {
    delete globalThis.__cardTestTake;
    hooks.deregister();
  }
});

test('openCards.shoot는 터치에서도 채널 압축을 겹치고 입력 페이지 버퍼 참조를 즉시 비운다', async () => {
  const cardsFolder = new URL('./cards/', import.meta.url).href;
  const page = { color: new Uint8Array(64), surface: new Uint8Array(64), relief: new Uint8Array(16) };
  const packedCalls = [], resolvers = [];
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (id === 'three' || id.startsWith('three/')) return { shortCircuit: true, url: threeStubUrl };
      if (context.parentURL?.startsWith(cardsFolder) && id === '../pictures/pack.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const packsCards = () => true;
            export const packCards = (pixels, w, h, options) => globalThis.__cardPackTest(pixels, w, h, options);
          `),
        };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === '../world-real/picture-size.js') {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export const touch = true;') };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './shoot.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const facing = 0.8;
            export function openStudio() {
              return { resize() {}, take() { return { read: Promise.resolve(), at: () => [0, 0], small: () => [0, 0] }; }, close() {} };
            }
          `),
        };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './page.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const pageWidth = 4;
            export const columns = () => ({ full: false, take: () => ({ x: 0, y: 0 }) });
            export const lopsided = () => 1;
            export const cropCells = (_, asked) => asked.map(index => ({ index, x: 0, y: 0, w: 2, h: 2, u: 0, v: 0, near: [0, 1] }));
            export const shelve = () => 4;
            export const layPage = () => globalThis.__cardPageTest;
          `),
        };
      }
      if (context.parentURL?.startsWith(cardsFolder) && id === './paint.js') {
        return {
          shortCircuit: true,
          url: 'data:text/javascript,' + encodeURIComponent(`
            export const stride = 44;
            export const leans = () => 0;
            export const stages = () => 0;
            export const cardPaint = () => ({ dispose() {} });
            export const cardShape = () => ({ shape: { boundingSphere: { makeEmpty() {}, copy() {}, union() {} }, dispose() {} }, rows: { array: new Float32Array(44), updateRanges: [] } });
          `),
        };
      }
      return next(id, context);
    },
  });
  globalThis.__cardPageTest = page;
  globalThis.__cardPackTest = (pixels, w, h, options) => {
    packedCalls.push({ bytes: pixels.byteLength, w, h, options });
    return new Promise(resolve => resolvers.push(() => resolve([{ data: new Uint8Array(16), width: w, height: h }, { data: new Uint8Array(4), width: w >> 1, height: h >> 1 }, { data: new Uint8Array(1), width: w >> 2, height: h >> 2 }])));
  };
  try {
    const { openCards } = await import('./cards/index.js?pack-overlap=1');
    const cleanups = [];
    const cards = openCards({
      renderer: { initTexture() {}, copyTextureToTexture() {} },
      lifetime: { defer: fn => cleanups.push(fn) },
      rule: { cell: 32, rings: [[0, 4]] },
      size: [512, 512], capacity: 4, layer: 0, name: 'Impostor test', paint: {}, relief: true,
    });
    const job = cards.shoot({ meshes: [{ geometry: { boundingBox: {} }, matrixWorld: {} }], burnt: [{}], length: 8 });
    for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(packedCalls.length, 3, 'color·surface·relief 압축을 겹쳐 보낸다');
    for (const resolve of resolvers) resolve();
    assert.equal(await job, 0);
    for (const fn of cleanups.toReversed()) fn();
  } finally {
    delete globalThis.__cardPageTest;
    delete globalThis.__cardPackTest;
    hooks.deregister();
  }
});

test('NOW LOADING 나침반과 모형·카드·오프닝 구조 규칙을 유지한다', async () => {
  const [bootInc, bootCss, openingCss, cards, pack, unitPrep, stage, starts, operation, flight, prep, flightEntry, battleIndex] = await Promise.all([
    'boot.inc', 'boot.css', 'battle/opening/opening.css', 'cards/index.js', 'pictures/pack.js', 'battle/unit-preparation.js',
    'battle/on-map/stage.js', 'battle/on-map/starts.js', 'battle/operation.js', 'world-real/map/flight.js', 'world-real/map/preparation.js',
    'world-real/map/flight-entry.js', 'battle/index.js',
  ].map(path => readFile(new URL('./' + path, import.meta.url), 'utf8')));

  assert.match(bootInc, /<span class="boot-compass"[^>]*>[\s\S]*<svg class="boot-sweep"/);
  assert.match(bootCss, /\.boot-sweep \{[^}]*will-change:transform/);
  assert.match(openingCss, /\.bg-frame:is\(\.active, \.coming\) \{[^}]*backface-visibility: hidden; contain: strict/);
  assert.match(openingCss, /#prog \{[^}]*transform: scaleX\(0\)/);
  assert.match(cards, /const maxActive = Math\.max\(2, concurrency \?\? \(touch \? 2 : 4\)\)/);
  assert.match(cards, /film = undefined;/);
  assert.match(cards, /page = undefined;/);
  assert.match(pack, /const lanes = 2\b/);
  assert.match(pack, /export async function packPictures\(/);
  assert.match(pack, /else await pause\(\);/);
  assert.match(unitPrep, /const queued = touch \? 2 : 3;/);
  assert.match(flightEntry, /Promise\.all\(\[assets, geometry\(\), world\.launchReady\(\), world\.receiveFlight\(\{ progress \}\)\]\)/);
  assert.ok(flightEntry.indexOf('emptyPools()') > flightEntry.indexOf('flight.submit('), '비행·평면도 제출이 끝난 뒤에 빈 풀을 비운다');
  assert.match(battleIndex, /async prepareEntry\(onPhase\) \{\s*await Promise\.all\(\[/);
  assert.match(starts, /if \(kept\) return true;/);
  assert.match(stage, /const staged = !flown && kept && !recalled && Boolean\(session\.prepared\);/);
  assert.match(stage, /await prepare\(\(\) => \{ until\?\.throwIfAborted\(\); warmth\.stand\(\); \}\);/);
  assert.match(operation, /const instant = Boolean\(immediateLaunch\?\.\(\)/);
  assert.match(flight, /export const flightWork = 4, flightLoading = 10, flightCalm = 3;/);
  assert.match(prep, /const calmQueue = preparationQueue\(flightCalm\);/);
  assert.ok(typeof battleOpening().ready === 'boolean');
  for (const source of [cards, pack, unitPrep, stage, starts, flight, prep, flightEntry, battleIndex]) {
    assert.doesNotMatch(source, /frustumCulled\s*=\s*false/);
  }
});

test('오프닝 중 건너뛰기 입력이 오면 battleWarmth의 calm 감속이 즉시 풀속도(veil)로 전환된다', async () => {
  const { battleWarmth } = await import('./battle/on-map/warm.js');
  let hurried = false;
  const cover = { get calm() { return !hurried; } };
  const warmth = battleWarmth({
    renderer: { getContext: () => ({}) }, world: {}, tiles: { battle: false, shelf: undefined },
    stage: {}, signal: new AbortController().signal, prepare: fn => fn(), step: fn => fn(),
    news: { tell() {}, hear: p => p }, reduced: false, session: {}, flight: {}, warm: {}, veil() {},
  });
  await warmth.behind(async () => {
    assert.equal(warmth.calm, true);
    assert.equal(warmth.covered(), 'calm');
    hurried = true;
    assert.equal(warmth.calm, false);
    assert.equal(warmth.covered(), 'veil');
  }, () => cover.calm);
  assert.equal(warmth.calm, false);
});
