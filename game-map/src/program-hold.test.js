// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import v8 from 'node:v8';
import vm from 'node:vm';
import * as THREE from 'three';
import { programHold } from './world-real/program-ready.js';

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

test('로딩에 없던 셰이더가 전투 중에 엮여도 그 조각이 닫힐 때 지워지지 않는다', () => {
  const { gl, renderer, scene, camera, open, close } = city(), held = programHold(renderer);
  held.keep(camera, scene);
  assert.equal(renderer.info.programs.length, 0, '로딩 전에는 붙들지 않는다');
  close(open());
  renderer.render(scene, camera);
  held.hold(camera, scene);
  const loaded = renderer.info.programs.length, tile = open(), late = renderer.info.programs.length;
  assert.ok(late > loaded, '새 셰이더가 엮여야 시험이 된다');
  held.keep(camera, scene);
  close(tile);
  assert.equal(renderer.info.programs.length, late, '전투 중에 엮인 셰이더가 지워졌다');
  close(open());
  assert.equal(renderer.info.programs.length, late);
  held.dispose();
  assert.equal(gl.live.size, 0);
});
