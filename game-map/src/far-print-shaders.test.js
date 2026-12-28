// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 먼 이름판의 셰이더가 로딩에서 엮은 것과 같은지 본다. 셰이더의 수와 열쇠는 진짜 three.js 가 준다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { stopShapes } from './world-real/bus-stops.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { unsent } from './world-real/detail-range/boxes.js';
import { build } from './world-real/detail-range/models.js';
import { limitReach } from './world-real/draw-reach.js';
import { patchMaterial } from './world-real/lod.js';
import { PrintSheet, printMaterial } from './world-real/print-sheet.js';
import { standIns, unmade } from './world-real/program-ready.js';
import { lettered } from './world-real/scenery.js';
import { rehearseStreet, streetMaterials } from './world-real/street-rehearsal.js';
import { tileWarmth } from './world-real/tile-warm.js';

const context = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : /^create.*Gradient$/.test(String(key)) ? () => ({ addColorStop() {} }) : key === 'createImageData' || key === 'getImageData' ? (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) : () => {}, set: () => true });
const farName = 'Impostor parkPiece names';

test('먼 이름판은 모형이 서기 전에도, 선 뒤에도 로딩에서 엮은 셰이더를 쓴다', async t => {
  const before = globalThis.document, closing = [];
  globalThis.document = { createElement: () => ({ width: 4, height: 4, getContext: () => context }) };
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(44, 1, .5, 900), output = new T.WebGLRenderTarget(8, 8);
  t.after(() => { for (const work of closing.reverse()) work(); output.dispose(); renderer.dispose(); globalThis.document = before; });
  scene.add(sun, sun.target); camera.updateMatrixWorld();
  const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => closing.push(work) } });
  const keys = () => renderer.info.programs.map(({ cacheKey }) => cacheKey).sort(), reach = limitReach(new T.Group()), detail = new T.Texture();
  async function programs(meshes) {
    for (const mesh of meshes) mesh.layers.enable(0);
    await warm(meshes, camera, output, work => work(), () => false);
    return keys();
  }

  const street = rehearseStreet(detail, stopShapes, { kept: true, packed: true }), shapes = standIns(stopShapes);
  closing.push(street.dispose, shapes.dispose);
  const plates = street.group.children.filter(({ isInstancedMesh, name }) => isInstancedMesh && ['Bus stop names', 'Wall letters', farName].includes(name)), samples = plates.filter(({ name }) => name === farName);
  assert.deepEqual(samples.map(({ material: { alphaTest } }) => alphaTest), [.5]);
  // 전차를 가릴 때 옅어지는 처리는 실제로도 `whole` 인 도형의 재질에 붙는다(occlusion.js).
  for (const { geometry, material } of plates) if (geometry.userData.whole) patchMaterial(material, 'battle-cover', shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (gl_FragCoord.x < 0.) discard;'); });
  reach.add(street.group);
  const others = await programs(plates.filter(mesh => !samples.includes(mesh))), ready = await programs(samples);
  assert.equal(ready.length, others.length + 1, '먼 이름판을 위해 더 엮는 셰이더는 오려 내는 것 하나다');

  const map = new T.CanvasTexture(document.createElement('canvas')), tile = new T.Group();
  map.colorSpace = T.SRGBColorSpace;
  const near = streetMaterials(printMaterial(map), detail), quads = () => new PrintSheet().quads([{ at: [0, 1, 0], run: [1, 0], size: [2, 1], box: [0, 0, 8, 4] }]);
  for (const material of [near.prints, near.cut]) lettered(tile, quads, material, [new T.Matrix4()]);
  makeDetailRange(tile, { kept() {}, packed: true, boxes: unsent });
  reach.add(tile);
  const names = tile.children.filter(({ name }) => name === farName);
  assert.deepEqual(names.map(({ material: { alphaTest } }) => alphaTest), [0, .5]);
  for (const mesh of names) {
    const { geometry } = mesh, shape = shapes.of(mesh), { alphaTest } = mesh.material;
    assert.ok(unmade(mesh) && shape, '모형이 서기 전에는 대역이 있다');
    // 투입 준비는 대역으로 바꿔 엮는다(tile-warm.js).
    mesh.geometry = shape;
    assert.deepEqual(await programs([mesh]), ready, `모형이 서기 전, 오려 내는 값 ${alphaTest}`);
    mesh.geometry = geometry;
    build(mesh);
    assert.ok(!unmade(mesh));
    assert.deepEqual(Object.keys(shape.attributes).sort(), Object.keys(mesh.geometry.attributes).sort());
    assert.deepEqual(await programs([mesh]), ready, `모형이 선 뒤, 오려 내는 값 ${alphaTest}`);
  }
  closing.push(() => { for (const { geometry, material } of tile.children) { geometry.dispose(); material.dispose(); } map.dispose(); });
});
