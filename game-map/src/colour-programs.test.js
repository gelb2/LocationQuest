// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 원래 three.js 와 빌드가 고친 three.js 로 실제 모형 재질을 그려, 색이 세 칸인 도형과 네 칸인 도형이 언제 셰이더를 함께 쓰는지 본다.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { lighten } from '../tools/three-frame-cost.mjs';
import { live, makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { groups, pieceBatches, poseTable } from './battle/cut-batch.js';
import { solidOf } from './world-real/cover-split.js';
import { buildLibrary, facadeMaterial } from './world-real/factory/material-library.js';
import { patchMaterial } from './world-real/lod.js';
import { copyMaterial } from './world-real/material-mirror.js';
import { partsMaterial } from './world-real/parts.js';
import { edgeOf, stagesOf } from './world-real/stage-paint.js';

async function built(t) {
  const file = join(dirname(createRequire(import.meta.url).resolve('three')), 'three.module.js'), folder = mkdtempSync(join(tmpdir(), 'three-')), copy = join(folder, 'three.mjs');
  t.after(() => rmSync(folder, { recursive: true }));
  writeFileSync(copy, lighten(readFileSync(file, 'utf8')).replaceAll('./three.core.js', pathToFileURL(join(dirname(file), 'three.core.js')).href));
  const three = await import(pathToFileURL(copy).href);
  Object.assign(three.ShaderChunk, THREE.ShaderChunk);
  return three;
}
/** 색이 `size` 칸인 상자. 0이면 색이 없다. 모형 재질이 읽는 나머지 속성도 단다. */
function box(size) {
  const shape = new THREE.BoxGeometry(2, 2, 2), { count } = shape.attributes.position;
  for (const [name, width] of [['finish', 3], ['slot', 4], ['lift', 1], ['pieceSlot', 1], ...size ? [['color', size]] : []]) shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * width).fill(name === 'color' ? .5 : 0), width));
  return shape;
}
/** `list` 의 물체를 그린다. 셰이더의 글, GPU 에 보낸 명령, 셰이더의 수를 준다. */
function film(three, list) {
  const gl = makeGl(), texts = [];
  gl.shaderSource = (shader, text) => { texts.push(text); shader.text = text; };
  const renderer = new three.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new three.Scene(), camera = new three.PerspectiveCamera(50, 2, .5, 500);
  camera.position.z = 20;
  scene.add(...list);
  const log = gl.log = [];
  renderer.render(scene, camera);
  return { texts, log, count: renderer.info.programs.length, again() { renderer.render(scene, camera); return renderer.info.programs.length; } };
}
/** 전투에서 옅어지는 건물의 재질처럼 버리는 줄을 덧댄다. */
function covering(material) {
  patchMaterial(material, 'battle-cover', shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (gl_FragCoord.x < 0.) discard;'); });
  return material;
}
const library = buildLibrary({ size: 16 }), nowhere = [0, -1000, 0];
const families = {
  'Factory facade': () => facadeMaterial(library),
  ...Object.fromEntries(['Building parts', 'Seoul civic buildings', 'Rail works', 'Facade civic'].map(name => [name, () => partsMaterial(name, undefined, nowhere)])),
};
const stage = (level, cut) => material => { const set = stagesOf(material); set.refresh(1); return set.pick(level, cut); };
/** 재질 하나에서 갈라져 나와 화면에 그려지는 것들. */
const forms = {
  가까움: material => material, LOD: stage(1, false), 임포스터: stage(2, false), '옅어지는 LOD': stage(1, true), '옅어지는 임포스터': stage(2, true),
  '원에 걸친 칸': material => edgeOf(material, 1), '버리지 않는 쌍둥이': solidOf, 사본: copyMaterial,
};
const pair = (make, form = one => one) => [4, 3].map(size => new THREE.Mesh(box(size), form(make())));
const crowds = make => [4, 3].map(size => { const many = new THREE.InstancedMesh(box(size), make(), 2); many.setColorAt(0, new THREE.Color('#fa3')); return many; });
const code = text => live(text).code.split('\n').map(line => line.trim()).filter(Boolean).join('\n');

/** 원래는 셰이더 둘, 고친 빌드는 네 칸의 것 하나인지 본다. */
function shared(three, make, name) {
  const before = film(THREE, make()), after = film(three, make());
  assert.deepEqual([before.count, after.count], [2, 1], name);
  assert.equal(after.again(), 1, name);
  assert.equal(after.texts.length, 2, name);
  assert.ok(after.texts.every(text => text.includes('#define USE_COLOR_ALPHA') && before.texts.includes(text)), `${name}: 원래 네 칸 색의 글이다`);
  return { before, after };
}

test('실제 모형 재질은 가까운 단계부터 원에 걸친 칸까지 색의 칸 수와 상관없이 셰이더 하나를 쓴다', async t => {
  const three = await built(t);
  for (const [name, family] of Object.entries(families)) {
    for (const [form, take] of Object.entries(forms)) shared(three, () => pair(() => covering(family()), take), `${name} ${form}`);
    shared(three, () => crowds(family), `${name} 여럿을 한 번에 그리는 메시`);
  }
});

test('원래 두 셰이더는 색을 받는 줄과 곱하는 줄만 다르다', () => {
  for (const [name, family] of Object.entries(families)) for (const [form, take] of Object.entries(forms)) {
    const { texts } = film(THREE, pair(() => covering(family()), take)), wide = text => text.includes('#define USE_COLOR_ALPHA'), place = text => text.includes('gl_Position =');
    const [four, three, fourPixel, threePixel] = [text => place(text) && wide(text), text => place(text) && !wide(text), text => !place(text) && wide(text), text => !place(text) && !wide(text)].map(want => code(texts.find(want)));
    assert.ok(four.includes('attribute vec4 color;') && four.includes('vColor *= color;'), `${name} ${form}`);
    assert.equal(four.replace('attribute vec4 color;', 'attribute vec3 color;').replace('vColor *= color;', 'vColor.rgb *= color;'), three, `${name} ${form}`);
    assert.equal(fourPixel, threePixel, `${name} ${form}`);
  }
});

test('색의 버퍼와 읽는 칸 수, 그리는 명령은 원래와 같다', async t => {
  const three = await built(t), sent = ({ log }) => log.filter(line => /^(bufferData|vertexAttribPointer|enableVertexAttribArray|draw(Elements|Arrays)\w*)\(/.test(line));
  for (const [name, family] of Object.entries(families)) {
    const list = pair(family), arrays = list.map(({ geometry }) => geometry.attributes.color.array), { before, after } = shared(three, () => pair(family), name);
    assert.ok(sent(before).some(line => line.startsWith('vertexAttribPointer')) && sent(before).filter(line => line.startsWith('draw')).length === 2);
    assert.deepEqual(sent(after), sent(before), name);
    film(three, list);
    assert.deepEqual(list.map(({ geometry: { attributes: { color } } }) => [color.itemSize, color.count]), [[4, 24], [3, 24]]);
    assert.ok(list.every(({ geometry }, i) => geometry.attributes.color.array === arrays[i]), '배열을 바꾸거나 복사하지 않는다');
  }
});

test('무너진 조각의 묶음도 색의 칸 수가 다른 두 버퍼에 셰이더 하나를 쓴다', async t => {
  const three = await built(t);
  for (const [name, family] of Object.entries(families)) for (const level of [0, 1, 2]) shared(three, () => {
    const bank = (index, size) => ({ geometry: box(size), slots: [undefined], pools: [], first: 0, spans: {}, index, kind: 'flat' });
    const { samples } = pieceBatches({ four: bank(0, 4), three: bank(1, 3) }, [[[family()], groups.parts, ['four', 'three']]], poseTable(1)), drawn = samples.filter(({ material }) => !material.isMeshDepthMaterial);
    assert.equal(drawn.length, 2);
    if (level) for (const mesh of drawn) mesh.material = stage(level, false)(mesh.material);
    return drawn;
  }, `${name} 조각 ${level}`);
});

test('표시가 없는 재질과 알파가 뜻을 갖는 재질은 원래처럼 가른다', async t => {
  const three = await built(t), parts = families['Building parts'], both = (make, name) => assert.deepEqual([film(THREE, make()).count, film(three, make()).count], [2, 2], name);
  both(() => pair(() => new THREE.MeshStandardMaterial({ vertexColors: true })), '표시가 없는 표준 재질');
  both(() => pair(() => partsMaterial('Bus stops', undefined, nowhere)), '단계가 없는 모형');
  for (const [name, more] of Object.entries({
    투명: { transparent: true, forceSinglePass: true },'다른 섞기': { blending: THREE.CustomBlending }, alphaTest: { alphaTest: .5 }, alphaHash: { alphaHash: true }, alphaToCoverage: { alphaToCoverage: true },
  })) both(() => pair(() => Object.assign(parts(), more)), name);
});

test('색이 없거나 모양이 바뀌거나 정수이거나 배열을 나눠 쓰는 도형은 원래처럼 가른다', async t => {
  const three = await built(t), colours = {
    '색 없음': shape => shape.deleteAttribute('color'),
    '정수 배열': shape => shape.setAttribute('color', new THREE.BufferAttribute(new Int32Array(72), 3)),
    '부호 없는 정수 배열': shape => shape.setAttribute('color', new THREE.BufferAttribute(new Uint32Array(72), 3)),
    '정수로 읽는 배열': shape => { shape.attributes.color.gpuType = THREE.IntType; },
    '나눠 쓰는 배열': shape => shape.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Float32Array(72), 3), 3, 0)),
  };
  for (const [name, change] of Object.entries(colours)) {
    const make = () => [4, 3].map(size => { const shape = box(size); if (size === 3) change(shape); return new THREE.Mesh(shape, families['Building parts']()); });
    assert.deepEqual([film(THREE, make()).count, film(three, make()).count], [2, 2], name);
  }
  // 두 도형 모두 색의 모양이 바뀐다. 남는 차이는 색의 칸 수뿐이다.
  const morphed = () => [4, 3].map(size => { const shape = box(size); shape.morphAttributes.color = [shape.attributes.color.clone()]; return new THREE.Mesh(shape, families['Building parts']()); });
  assert.deepEqual([film(THREE, morphed()).count, film(three, morphed()).count], [2, 2], '색의 모양 바꿈');
});

test('이어 그려도 셰이더를 다시 고르지 않고, 한 재질을 번갈아 써도 셰이더가 늘지 않는다', async t => {
  const three = await built(t), list = pair(families['Building parts']);
  let asked = 0;
  for (const { material } of list) { const key = material.customProgramCacheKey(); material.customProgramCacheKey = () => { asked++; return key; }; }
  const { again } = film(three, list), first = asked;
  assert.ok(first >= 2);
  again(); again();
  assert.equal(asked, first);
  const one = families['Factory facade'](), turns = film(three, [4, 3, 4, 3].map(size => new THREE.Mesh(box(size), one)));
  assert.deepEqual([turns.count, turns.again(), turns.texts.length], [1, 1, 2]);
});
