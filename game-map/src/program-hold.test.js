// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { programHold } from './world-real/program-ready.js';
import { tileWarmth } from './world-real/tile-warm.js';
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

test('로딩에서 전투를 준비하면 탐색에서 걷는 사람이 처음 보일 때 셰이더를 엮지 않는다', async () => {
  const { renderer, scene, camera } = city(), crowd = makeCrowd(), tank = new THREE.Group().add(...[1, 2, 3, 4, 5].map(() => new THREE.PointLight())), output = new THREE.WebGLRenderTarget(4, 4);
  scene.add(crowd.mesh, tank);
  camera.layers.enableAll();
  const defers = [], warmth = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => defers.push(work) }, mats: {}, walkers: crowd.mesh, street() {} });
  // 전투의 빛은 전차에 달려 있고, 준비를 부르는 동안만 켠다(battle/on-map/warm.js 의 lit).
  const ready = warmth.battle([crowd.mesh], camera, output, async work => work(), () => false);
  tank.visible = false;
  await ready;
  const walkers = () => renderer.info.programs.filter(({ name }) => name === 'Walkers').length;
  assert.equal(walkers(), 2);
  crowd.mesh.visible = true;
  renderer.setRenderTarget(output);
  renderer.render(scene, camera);
  assert.equal(walkers(), 2);
  for (const work of defers) work();
});
