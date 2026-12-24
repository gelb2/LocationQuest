// 정본: [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 광주 일러스트 3D 지도(game-map/src/world-3d.js)를 가짜 그리기 장치로 세우고, 장면의 물체·빛과 누름·시간마다 바뀐 것, 치울 때 버린 것을 적는다.
// 다시 적기: node verification/illustration-3d/record.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';

const three = import.meta.resolve('three'), stage = globalThis.illustrationStage = { THREE };
// 화면에 그리는 장치와 사진으로 만든 재질만 대역이다. 장면을 짓는 코드와 다리 모형은 진짜다.
const instead = {
  'fake:three': `export * from '${three}'; export const { WebGLRenderer, PMREMGenerator } = illustrationStage;`,
  '/surfaces.js': 'export const { imageTexture, buildSurfaces, surfaceMaps, shopSign } = illustrationStage;',
  '/render-measure.js': 'export const measureRendering = (host, renderer, name) => illustrationStage.measure(name);',
};
registerHooks({
  resolve(id, context, next) {
    if (id === 'three' && context.parentURL?.includes('/game-map/src/')) return { url: 'fake:three', shortCircuit: true };
    return next(id, context);
  },
  load(url, context, next) {
    const end = Object.keys(instead).find(each => url.endsWith(each));
    if (end) return { format: 'module', source: instead[end], shortCircuit: true };
    if (url.endsWith('/world-3d.js')) return { format: 'module', source: readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.BASE_URL', "'/'"), shortCircuit: true };
    return next(url, context);
  },
});
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const model = readFileSync(new URL('../../game-map/public/assets/footbridge.glb', import.meta.url));

const sum = (...parts) => { const hash = createHash('sha256'); for (const part of parts) if (part !== undefined) hash.update(ArrayBuffer.isView(part) ? Buffer.from(part.buffer, part.byteOffset, part.byteLength) : String(part)); return hash.digest('hex').slice(0, 10); };
const plain = value => value?.isTexture ? 'T' + value.name : value?.isColor ? value.getHexString() : value?.toArray ? value.toArray().map(n => +(n?.toFixed?.(4) ?? n)).join() : typeof value === 'number' ? +value.toFixed(5) : typeof value === 'object' ? '' : String(value);
const paint = material => material && [material].flat().map(each => Object.entries(each).filter(([key]) => !/uuid|^id$|version|^_|userData|defines/.test(key)).map(([key, value]) => key + '=' + (key === 'uniforms' ? Object.entries(value).map(([name, { value: set }]) => name + ':' + plain(set)).join(';') : plain(value))).join('|')).join('||');

class Page extends EventTarget {
  heard = 0; style = {}; attributes = {}; clientWidth = 900; clientHeight = 600; ownerDocument = this; box = { left: 10, top: 20, width: 900, height: 600 };
  addEventListener(type, run, options) { this.heard++; options?.signal?.addEventListener('abort', () => this.heard--); super.addEventListener(type, run, options); }
  removeEventListener(type, run, options) { this.heard--; super.removeEventListener(type, run, options); }
  getRootNode() { return this; } setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return true; } setAttribute(name, value) { this.attributes[name] = value; }
  getBoundingClientRect() { return this.box; } append(...parts) { this.parts = parts; } remove() { stage.say('그림판 치움'); }
}

async function session(name, { reduced = false, search = '', broken }, each) {
  let said = []; const kept = {}, thrown = new Map(), say = (...words) => stage.say(...words);
  // 모듈은 대역을 처음 한 번만 받는다. 대역은 늘 지금 판을 본다.
  stage.say = (...words) => said.push(words.join(' ')); stage.broken = broken;
  const patched = [THREE.BufferGeometry, THREE.Material, THREE.Texture, THREE.InstancedMesh, THREE.DirectionalLightShadow ?? THREE.LightShadow, THREE.Skeleton].map(kind => { const own = kind.prototype, before = own.dispose; own.dispose = function() { thrown.set(kind.name, (thrown.get(kind.name) ?? 0) + 1); return before?.call(this); }; return () => { own.dispose = before; }; });
  const random = Math.random; let at = 7; Math.random = () => (at = at * 16807 % 2147483647) / 2147483647;
  const seen = new Set();
  Object.assign(stage, {
    WebGLRenderer: class {
      constructor(options) { say('장치', JSON.stringify(options)); this.domElement = new Page(); stage.canvas = this.domElement; stage.renderer = this; }
      shadowMap = {}; capabilities = { getMaxAnisotropy: () => 16 }; extensions = { has: () => false }; getPixelRatio() { return this.ratio; } setPixelRatio(ratio) { this.ratio = ratio; }
      setSize(w, h) { say('크기', w, h); } render(scene, camera) { stage.scene = scene; stage.camera = camera; say('그림'); } dispose() { say('장치 치움'); }
    },
    PMREMGenerator: class { fromEquirectangular(sky) { say('하늘', sky.mapping); return { texture: Object.assign(new THREE.Texture(), { name: 'env ' + sky.name }), dispose: () => say('하늘 치움') }; } dispose() { say('하늘 장치 치움'); } },
    imageTexture(size, run) { const told = [], ctx = new Proxy({}, { get: (_, key) => (...args) => { told.push(String(key) + args); return { addColorStop: (...stop) => told.push(stop.join()) }; }, set: (_, key, value) => { told.push(String(key) + '=' + (typeof value === 'string' ? value : '')); return true; } }); run(ctx, size); return Object.assign(new THREE.Texture(), { name: sum(told.join('/')) }); },
    shopSign: (...words) => Object.assign(new THREE.Texture(), { name: words.join() }),
    buildSurfaces: () => Object.fromEntries(['gravel', 'retaining', 'roof', 'tarmac'].map(key => [key, new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.Texture(), { name: key }) })])),
    async surfaceMaps(renderer, kind, roles, repeat) { say('재질', kind, roles, repeat ?? ''); if (stage.broken === kind) throw new Error('없음 ' + kind); return Object.fromEntries(roles.map(role => [role, Object.assign(new THREE.Texture(), { name: kind + role })])); },
    measure: label => { say('재기', label); return { before: () => say('재기 앞'), after: () => say('재기 뒤'), destroy: () => say('재기 끝') }; },
  });
  const fake = { matchMedia: () => ({ matches: reduced }), devicePixelRatio: 2, location: { search }, ResizeObserver: class { constructor(run) { stage.resize = run; } observe() { say('크기 보기'); } disconnect() { say('크기 그만 보기'); } } };
  for (const key in fake) { kept[key] = Object.getOwnPropertyDescriptor(globalThis, key); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: fake[key] }); }
  const load = GLTFLoader.prototype.loadAsync;
  GLTFLoader.prototype.loadAsync = async function(url) { say('모형', url); if (broken === 'bridge') throw new Error('없음 다리'); return this.parseAsync(model.buffer.slice(model.byteOffset, model.byteOffset + model.byteLength), ''); };
  const host = new Page(), told = () => { const line = said.join(' / '); said = []; return line; };
  const lights = () => { const list = []; stage.scene.traverse(node => { if (node.isLight) list.push(`${node.type} ${node.color.getHexString()} ${node.groundColor?.getHexString() ?? ''} ${node.intensity} ${plain(node.position)}`); }); return sum(list.join()); };
  const go = (label, run) => { const answer = run?.(); each(`${name} · ${label} | ${told()} | 눈 ${plain(stage.camera.position)} ${plain(stage.camera.quaternion)} ${stage.camera.aspect.toFixed(3)} 듣기 ${stage.canvas.heard} 빛 ${lights()} 밝기 ${stage.renderer.toneMappingExposure} 배경 ${plain(stage.scene.background)} ${plain(stage.scene.environment)} ${stage.scene.fog.color.getHexString()} 장면 ${digest()}${answer ?? ''}`); };
  const digest = () => { const list = []; stage.scene.traverse(node => { if (node.isMesh || node.isPoints) list.push(plain(node.position), plain(node.quaternion), plain(node.scale), sum(paint(node.material)), node.isPoints ? sum(node.geometry.attributes.position.array) : ''); }); return sum(list.join()); };
  try {
    const { makeWorld3D } = await import('../../game-map/src/world-3d.js');
    let map;
    try { map = await makeWorld3D(host, index => say('고름', index), () => say('따라가기 끝')); } catch (error) { each(`${name} · 못 엶 | ${error.message} ${error.cause?.message} | ${told()} | 버림 ${[...thrown].join(' ')}`); return; }
    map.frame(.016); each(`${name} · 세움 | ${told()} | ${JSON.stringify(stage.canvas.attributes)} ${stage.renderer.ratio} ${JSON.stringify(stage.renderer.shadowMap)}`);
    stage.scene.traverse(node => { const { geometry } = node; const line = [node.type, node.name, plain(node.position), plain(node.quaternion), plain(node.scale), node.castShadow, node.receiveShadow, node.count ?? '', geometry ? sum(...Object.values(geometry.attributes).map(({ array }) => array), geometry.index?.array) : '', sum(paint(node.material)), node.instanceMatrix ? sum(node.instanceMatrix.array, node.instanceColor?.array) : '', node.shadow ? JSON.stringify([node.shadow.camera.left, node.shadow.camera.far, node.shadow.mapSize, node.shadow.bias, node.shadow.normalBias]) : ''].join(' '); if (name === '낮') each(`물체 ${line}`); else seen.add(line); });
    if (seen.size) each(`${name} · 물체 ${sum(...seen)}`);
    const pins = []; stage.scene.traverse(node => { if (node.userData.pointIndex !== undefined) pins.push(node); });
    const point = (type, x, y, more = {}) => stage.canvas.dispatchEvent(Object.defineProperties(new Event(type), Object.fromEntries(Object.entries({ isPrimary: true, clientX: x, clientY: y, pageX: x, pageY: y, pointerId: 1, pointerType: 'mouse', button: 0, ...more }).map(([key, value]) => [key, { value }]))));
    const spot = i => { stage.camera.updateMatrixWorld(); const seat = pins[i].position.clone().project(stage.camera); return [10 + (seat.x * .5 + .5) * 900, 20 + (.5 - seat.y * .5) * 600]; };
    const press = (x, y, dx = 0, dy = 0, more) => { point('pointerdown', x, y, more); point('pointermove', x + dx, y + dy, more); point('pointerup', x + dx, y + dy, more); map.frame(.016); };
    go('가만히', () => map.frame(.1));
    for (const i of pins.keys()) go('핀 ' + i, () => press(...spot(i))); go('핀 곁', () => { const [x, y] = spot(1); press(x + 23, y); }); go('핀 밖', () => press(12, 22)); go('살짝 끌고 놓음', () => { const [x, y] = spot(0); press(x, y, 4, 2); }); go('끎', () => press(400, 300, 60, 30)); go('둘째 손가락', () => press(...spot(0), 0, 0, { isPrimary: false })); go('끊긴 누름', () => { const [x, y] = spot(0); point('pointerdown', x, y); point('pointercancel', x, y); point('pointerup', x, y); map.frame(.016); });
    go('저녁', () => { map.light(true); map.frame(.016); }); go('확대', () => { map.zoom(1.6); map.frame(.016); }); go('걷기', () => { map.update([-20, 6], 2, false); map.frame(.05); map.update([-19, 7], 2, false); map.frame(.05); }); go('따라가기', () => { map.update([10, -8], 3, true); for (let i = 0; i < 20; i++) map.frame(.03); }); go('가까이', () => { map.detailView(); map.frame(.016); }); go('낮', () => { map.light(false); map.frame(.016); }); go('처음으로', () => { map.reset(); map.frame(.016); });
    go('핀이 등 뒤', () => { stage.camera.position.set(0, 5, -200); const [x, y] = spot(0); press(x, y); }); go('크기', () => { host.box = { left: 0, top: 0, width: 300.4, height: 0 }; stage.resize(); map.frame(.016); });
    thrown.clear(); map.destroy(); each(`${name} · 치움 | ${told()} | 듣기 ${stage.canvas.heard} 버림 ${[...thrown].join(' ')}`);
  } finally {
    GLTFLoader.prototype.loadAsync = load; Math.random = random; for (const undo of patched) undo();
    for (const key in fake) if (kept[key]) Object.defineProperty(globalThis, key, kept[key]); else delete globalThis[key];
  }
}

export async function sessions() {
  const out = [], each = line => out.push(line);
  for (const [name, given] of Object.entries({ 낮: {}, '움직임 줄임': { reduced: true }, 재기: { search: '?measure=1' }, '하늘만 비침': { search: '?reflection=sky&measure=1' }, '재질 없음': { broken: 'land' }, '다리 없음': { broken: 'bridge' } })) await session(name, given, each);
  return out.join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions());
