// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { battleStage } from './battle/on-map/stage.js';
import { battlePresence } from './battle/presence.js';
import { PointLight } from './battle/three.js';
import { unitLayer } from './shared/unit-layers.js';
import { battleLamps, lampSlots, restingLamps } from './world-real/frame-values.js';
import { programHold } from './world-real/program-ready.js';
import { flightDrawables, tileWarmth } from './world-real/tile-warm.js';
import { makeCrowd } from './world-real/walkers.js';

v8.setFlagsFromString('--expose_gc');
const collect = vm.runInNewContext('gc');

/** three.js가 실제로 셰이더를 엮고 놓게 하는 빈 WebGL. 지우지 않은 셰이더를 `live`에 센다. */
function blankGl() {
  const live = new Set(), names = new Map(), id = name => { if (!names.has(name)) names.set(name, 0x10000 + names.size); return names.get(name); };
  const own = {
    live, canvas: { width: 4, height: 4, style: {}, addEventListener() {}, removeEventListener() {} },
    getContextAttributes: () => ({ alpha: true }), getExtension: () => null, getSupportedExtensions: () => [], isContextLost: () => false,
    getParameter: name => name === id('VERSION') ? 'WebGL 2.0' : name === id('SCISSOR_BOX') || name === id('VIEWPORT') ? new Int32Array([0, 0, 4, 4]) : 16,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), getProgramInfoLog: () => '', getShaderInfoLog: () => '',
    createProgram() { const program = {}; live.add(program); return program; }, deleteProgram: program => live.delete(program),
    getProgramParameter: (program, name) => name === id('LINK_STATUS') || 0, getShaderParameter: () => true,
  };
  return new Proxy(own, { get: (target, key) => key in target ? target[key] : typeof key === 'string' && /^[A-Z0-9_]+$/.test(key) ? id(key) : /^create/.test(String(key)) ? () => ({}) : () => undefined });
}

function city() {
  const gl = blankGl(), renderer = new THREE.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.add(new THREE.DirectionalLight());
  /** 셰이더가 서로 다른 물체 셋이 든 조각. */
  const open = () => {
    const tile = new THREE.Group();
    for (const options of [{}, { side: THREE.DoubleSide }, { flatShading: true }]) {
      const map = new THREE.DataTexture(new Uint8Array(4 * 256 * 256), 256, 256);
      map.needsUpdate = true;
      tile.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map, ...options })));
    }
    scene.add(tile);
    renderer.render(scene, camera);
    return tile;
  };
  const close = tile => { scene.remove(tile); for (const { geometry, material } of tile.children) { material.map.dispose(); material.dispose(); geometry.dispose(); } };
  return { gl, renderer, scene, camera, open, close };
}

test('조각이 닫혀도 로딩에서 엮은 셰이더는 남고, 두 회차를 돌아도 수가 늘지 않으며, 지도를 닫으면 모두 지운다', () => {
  const { gl, renderer, scene, camera, open, close } = city(), held = programHold(renderer);
  let tile = open();
  held.hold(camera, scene);
  const loaded = renderer.info.programs.length, ids = renderer.info.programs.map(({ id }) => id).sort();
  for (let round = 0; round < 2; round++) {
    close(tile);
    assert.equal(renderer.info.programs.length, loaded, '조각이 닫힐 때 셰이더가 지워졌다');
    tile = open();
    held.hold(camera, scene);
    assert.deepEqual(renderer.info.programs.map(({ id }) => id).sort(), ids, '다시 온 조각이 셰이더를 새로 엮었다');
  }
  close(tile);
  held.dispose();
  assert.equal(renderer.info.programs.length, 0);
  assert.equal(gl.live.size, 0);
});

test('셰이더를 붙들어도 닫힌 조각의 재질과 그림, 배열은 수거된다', async () => {
  const { renderer, scene, camera, open, close } = city(), held = programHold(renderer);
  const gone = (() => {
    const tile = open();
    held.hold(camera, scene);
    const refs = tile.children.flatMap(({ geometry, material }) => [material, material.map, material.map.image.data, geometry.attributes.position.array].map(each => new WeakRef(each)));
    close(tile);
    return refs;
  })();
  renderer.render(scene, camera);
  for (let i = 0; i < 3; i++) { await new Promise(resolve => setTimeout(resolve, 10)); collect(); }
  assert.deepEqual(gone.map(ref => Boolean(ref.deref())), gone.map(() => false));
  held.dispose();
});

test('직접 쓴 셰이더는 같은 원문을 쓰는 재질이 하나라도 남아 있어야 다시 엮지 않는다', () => {
  const run = standIn => {
    const { renderer, scene, camera } = city(), held = programHold(renderer);
    const water = () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }));
    const first = water(), kept = water();
    scene.add(first);
    if (standIn) { renderer.compile(kept, camera, scene); }
    renderer.render(scene, camera);
    held.hold(camera, scene);
    const loaded = renderer.info.programs.length;
    scene.remove(first);
    first.material.dispose();
    scene.add(water());
    renderer.render(scene, camera);
    return renderer.info.programs.length - loaded;
  };
  assert.equal(run(false), 1, 'three.js가 원문의 번호를 갖고 있게 바뀌었으면 물의 대역은 없어도 된다');
  assert.equal(run(true), 0);
});

test('전투의 점광이 켜지고 꺼져도 어느 카메라에서나 점광의 수가 같아 셰이더를 새로 엮지 않는다', () => {
  const { renderer, scene, camera: first, open } = city(), tank = new THREE.Group(), foes = new THREE.Group();
  for (const [group, count] of [[tank, battleLamps - 1], [foes, 1]]) {
    for (let i = 0; i < count; i++) { const muzzle = new PointLight(0xffffff, 1, 18); muzzle.layers.set(unitLayer); group.add(muzzle); }
    group.visible = false;
    scene.add(group);
  }
  const eye = (...layers) => { const camera = new THREE.PerspectiveCamera(); for (const layer of layers) camera.layers.enable(layer); return camera; };
  // 탐색과 비행, 그 강 거울, 전투, 그 강 거울의 카메라가 보는 층이다.
  const calm = [eye(1, 2), eye(), eye(1, 2, unitLayer), eye(unitLayer)], fight = [eye(1, 2, unitLayer), eye(unitLayer)];
  const counts = () => { let on = 0; scene.traverseVisible(({ isPointLight }) => { if (isPointLight) on++; }); return on; };
  const rest = restingLamps(scene);
  first.layers.enable(unitLayer);
  open();
  const loaded = renderer.info.programs.length;
  for (const [tankLit, foesLit] of [[true, true], [false, false], [true, false], [false, true], [true, true]]) {
    tank.visible = tankLit; foes.visible = foesLit;
    assert.equal(counts(), battleLamps);
    for (const camera of tankLit && foesLit ? fight : tankLit || foesLit ? [] : calm) renderer.render(scene, camera);
    open();
    assert.equal(renderer.info.programs.length, loaded, `전차 ${tankLit} 적 ${foesLit}`);
  }
  rest.dispose();
  tank.visible = foes.visible = false;
  assert.equal(counts(), 0);
  renderer.render(scene, calm[0]);
  assert.equal(renderer.info.programs.length, loaded * 2, 'three.js의 열쇠에서 점광의 수가 빠졌으면 자리를 채우지 않아도 된다');
  for (const group of [tank, foes]) for (const light of group.children) light.dispose();
});

test('포구 화염과 방해등이 겹치고 포신이 하나씩 숨어도 점광의 수는 늘 같다', () => {
  const scene = new THREE.Scene(), rest = restingLamps(scene), guns = Array.from({ length: battleLamps }, () => new THREE.Group());
  for (const gun of guns) scene.add(gun.add(new PointLight(0xffffff, 0, 18)));
  for (let hidden = 0; hidden < 2 ** battleLamps; hidden++) {
    guns.forEach((gun, i) => { gun.visible = !(hidden >> i & 1); gun.children[0].intensity = (hidden + i) % 3; });
    let on = 0;
    scene.traverseVisible(({ isPointLight }) => { if (isPointLight) on++; });
    assert.equal(on, battleLamps, hidden.toString(2));
  }
  rest.dispose();
  for (const gun of guns) gun.children[0].dispose();
});

test('전투가 만드는 광원은 전차의 포구 셋과 방해등, 적의 포구뿐이고, 켜고 끌 때 세기만 바꾼다', () => {
  const sites = [], switched = [];
  for (const folder of ['../../game-mode/src/', './battle/']) {
    const root = new URL(folder, import.meta.url);
    for (const file of readdirSync(root, { recursive: true })) {
      if (!file.endsWith('.js')) continue;
      const text = readFileSync(new URL(file, root), 'utf8');
      for (const [, kind] of text.matchAll(/new (?:\w+\.)?((?:Point|Spot|RectArea)Light)\(/g)) sites.push(`${file} ${kind}`);
      if (/(?:flLight|shtoraLight|[mM]uzzleLight|\.light)\.(?:visible|layers|removeFromParent)\b/.test(text)) switched.push(file);
    }
  }
  assert.deepEqual(sites.sort(), ['enemies/assets.js PointLight', 'tank/hull.js PointLight', 'tank/hull.js PointLight']);
  assert.deepEqual(switched, []);
  const hull = readFileSync(new URL('../../game-mode/src/tank/hull.js', import.meta.url), 'utf8');
  const barrels = hull.match(/\[([^\]]+)\]\.forEach\([^{]*\{(?:(?!\n\}\);)[\s\S])*new THREE\.PointLight\(/)[1].split(',').length;
  assert.equal(barrels + 2, battleLamps);
  assert.ok(battleLamps <= lampSlots);
});

test('탐색을 준비할 때 늘 숨어 있는 전투의 물체는 건너뛴다', () => {
  const scene = new THREE.Scene(), tank = new THREE.Group(), wall = new THREE.Mesh(), rubble = new THREE.Mesh();
  tank.userData.battleOnly = true;
  tank.add(new THREE.Mesh());
  rubble.visible = false;
  scene.add(tank, wall, rubble);
  const camera = new THREE.PerspectiveCamera();
  assert.deepEqual(flightDrawables([scene], camera, false, undefined, true), [wall, rubble]);
  assert.equal(flightDrawables([scene], camera).length, 3);
});

test('나오는 준비를 하는 동안만 전투의 물체와 빛을 모두 숨긴다', () => {
  const lights = new THREE.Group(), foes = new THREE.Group(), dust = new THREE.Mesh();
  dust.visible = false;
  const { unseen, previewLights } = battlePresence({ lamps: [lights] }, [lights, foes], [dust]).previews;
  assert.equal(unseen(() => [lights, foes, dust].some(({ visible }) => visible)), false);
  assert.deepEqual([lights, foes, dust].map(({ visible }) => visible), [true, true, false]);
  assert.throws(() => unseen(() => { throw new Error('끊김'); }));
  assert.equal(foes.visible, true, '준비가 끊겨도 되돌린다');
  previewLights(false);
  assert.deepEqual([lights.visible, foes.visible], [false, true]);
});

test('탐색 주소의 로딩은 먼 풍경을 받기 시작한 뒤에 전투의 셰이더를 엮는다', async t => {
  // 먼 땅과 한강, 명소는 지도를 처음 갱신할 때 받기 시작한다. 엮는 일이 앞서면 투입할 때 그 셰이더를 엮는다.
  const before = globalThis.document;
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, visibilityState: 'visible' });
  t.after(() => { globalThis.document = before; });
  const seen = [], camera = {}, target = {}, note = name => async () => { seen.push(name); };
  const world = { update(seconds, ...view) { seen.push('먼 풍경 받기 시작'); assert.deepEqual([view[0], view[2]], [camera, target], '탐색의 카메라로 받는다'); },
    prepareBattle: note('출발지 조각'), growBattle: async () => {}, releaseBattleView() {} };
  const { prepare } = battleStage({ world, tiles: { battleReady: true }, cameras: { camera, target }, flight: {}, veil() {}, session: {},
    spots: { site: () => ({ at: [0, 0] }) }, warmth: { load: note('전투 만들기'), staged: note('셰이더 엮기') } });
  await prepare();
  assert.ok(seen.includes('먼 풍경 받기 시작'), '먼 풍경을 받지 않고 준비를 끝냈다');
  assert.ok(seen.indexOf('먼 풍경 받기 시작') < seen.indexOf('셰이더 엮기'), seen.join(' → '));
});

test('로딩에서 전투를 준비하면 탐색에서 걷는 사람이 처음 보일 때 셰이더를 엮지 않는다', async () => {
  const { renderer, scene, camera } = city(), crowd = makeCrowd(), tank = new THREE.Group().add(...Array.from({ length: battleLamps }, () => new PointLight())), output = new THREE.WebGLRenderTarget(4, 4);
  scene.add(crowd.mesh, tank);
  camera.layers.enableAll();
  const rest = restingLamps(scene), defers = [], warmth = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => defers.push(work) }, mats: {}, street() {} });
  // 전투의 빛은 전차에 달려 있고, 준비를 부르는 동안만 켠다(battle/on-map/warm.js 의 lit).
  const ready = warmth.battle([crowd.mesh], camera, output, async work => work(), () => false);
  tank.visible = false;
  await ready;
  const walkers = () => renderer.info.programs.filter(({ name }) => name === 'Walkers').length;
  assert.equal(walkers(), 1);
  crowd.mesh.visible = true;
  renderer.setRenderTarget(output);
  renderer.render(scene, camera);
  assert.equal(walkers(), 1);
  rest.dispose();
  for (const work of defers) work();
});
