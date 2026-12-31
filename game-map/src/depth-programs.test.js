// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 원래 three.js 와 빌드가 고친 three.js 로 같은 깊이 재질을 그려, 셰이더의 수와 나누어야 하는 조건을 견준다.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { depthEdits } from '../tools/three-depth-programs.mjs';
import { edits, lighten } from '../tools/three-frame-cost.mjs';
import { live, makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { depthOf, poseTable } from './battle/cut-batch.js';
import { limitReach } from './world-real/draw-reach.js';

async function built(t, list = edits) {
  const file = join(dirname(createRequire(import.meta.url).resolve('three')), 'three.module.js'), folder = mkdtempSync(join(tmpdir(), 'three-')), copy = join(folder, 'three.mjs');
  t.after(() => rmSync(folder, { recursive: true }));
  writeFileSync(copy, lighten(readFileSync(file, 'utf8'), list).replaceAll('./three.core.js', pathToFileURL(join(dirname(file), 'three.core.js')).href));
  const three = await import(pathToFileURL(copy).href);
  Object.assign(three.ShaderChunk, THREE.ShaderChunk);
  return three;
}
const picture = (three, channel = 0) => Object.assign(new three.DataTexture(new Uint8Array(16).fill(90), 2, 2), { needsUpdate: true, channel });
const box = (three, size) => {
  const shape = new three.BoxGeometry(2, 2, 2);
  if (size) shape.setAttribute('color', new three.BufferAttribute(new Float32Array(shape.attributes.position.count * size).fill(.5), size));
  return shape;
};
const mesh = (three, values, shape = box(three)) => new three.Mesh(shape, new three.MeshDepthMaterial(values));
function crowd(three, values, coloured) {
  const many = new three.InstancedMesh(box(three), new three.MeshDepthMaterial(values), 2);
  if (coloured) many.setColorAt(0, new three.Color('#fa3'));
  return many;
}
/** `make(three)` 가 만든 물체를 그린다. 셰이더의 글과 GPU 에 보낸 명령, 셰이더의 수를 준다. */
function film(three, make, prepare) {
  const gl = makeGl(), texts = [];
  gl.shaderSource = (shader, text) => { texts.push(text); shader.text = text; };
  const renderer = new three.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new three.Scene(), camera = new three.PerspectiveCamera(50, 2, .5, 500);
  camera.position.z = 20;
  prepare?.(renderer, scene, three);
  scene.add(...make(three));
  const log = gl.log = [];
  renderer.render(scene, camera);
  return { texts, log, count: renderer.info.programs.length, depth: renderer.info.programs.filter(program => program.type === 'MeshDepthMaterial').length, again() { renderer.render(scene, camera); return renderer.info.programs.length; } };
}
/** 그림, 색, 그리는 면만 다른 깊이 재질 열하나. 자리는 물체와 인스턴스 두 가지다. */
const loose = three => [
  ...[three.FrontSide, three.BackSide, three.DoubleSide].flatMap(side => [mesh(three, { side }), mesh(three, { side, map: picture(three) })]),
  mesh(three, { map: picture(three, 1) }),
  ...[3, 4].map(size => { const one = mesh(three, {}, box(three, size)); one.material.vertexColors = true; return one; }),
  crowd(three, {}, false), crowd(three, {}, true),
];

test('그림, 색, 그리는 면만 다른 깊이는 물체와 인스턴스마다 셰이더 하나를 쓴다', async t => {
  const three = await built(t), before = film(THREE, loose), after = film(three, loose);
  assert.deepEqual([before.count, after.count], [11, 2]);
  assert.equal(after.again(), 2);
});

test('앞뒤 면을 고르는 명령과 그리는 명령은 원래와 같다', async t => {
  const three = await built(t), sent = ({ log }) => log.filter(line => /^(cullFace|frontFace|enable|disable|depthFunc|depthMask|colorMask|draw\w+)\(/.test(line));
  const before = sent(film(THREE, loose)), after = sent(film(three, loose));
  assert.ok(before.some(line => line.startsWith('frontFace')) && before.some(line => line.startsWith('disable')) && before.filter(line => line.startsWith('draw')).length === 11);
  assert.deepEqual(after, before);
});

test('원래 three.js 의 깊이 셰이더에서 그림과 색을 읽는 줄을 빼면 남는 코드가 같다', () => {
  const words = /\b(map|mapTransform|vMapUv|sampledDiffuseColor|diffuseColor|color|instanceColor|uv[123])\b/;
  const kept = film(THREE, loose).texts.map(text => live(text).code.split('\n').map(line => line.trim()).filter(line => line && !words.test(line)).join('\n'));
  const pixel = kept.filter(text => text.includes('gl_FragColor =')), place = kept.filter(text => text.includes('gl_Position ='));
  assert.deepEqual([pixel.length, place.length], [11, 11]);
  assert.deepEqual([new Set(pixel).size, new Set(place).size], [1, 2], '화소 하나, 꼭짓점은 물체와 인스턴스 둘');
});

test('깊이나 버리는 화소를 바꾸는 조건은 원래처럼 가른다', async t => {
  const three = await built(t), values = {
    alphaTest: () => ({ alphaTest: .5 }), alphaHash: () => ({ alphaHash: true }), alphaMap: T => ({ alphaMap: picture(T) }), 투명: () => ({ transparent: true }),
    alphaToCoverage: () => ({ alphaToCoverage: true }), 변위: T => ({ displacementMap: picture(T) }), '다른 포장': T => ({ depthPacking: T.RGBADepthPacking }), '자르는 면': T => ({ clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 5)] }),
  };
  const shapes = {
    뼈대(T, material) {
      const shape = box(T), count = shape.attributes.position.count, bone = new T.Bone();
      shape.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(count * 4), 4)); shape.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(count * 4).fill(.25), 4));
      const skin = new T.SkinnedMesh(shape, material); skin.add(bone); skin.bind(new T.Skeleton([bone])); return skin;
    },
    '모양 바꿈'(T, material) { const shape = box(T); shape.morphAttributes.position = [shape.attributes.position.clone()]; return new T.Mesh(shape, material); },
    '묶음 메시'(T, material) { const batch = new T.BatchedMesh(1, 24, 36, material); batch.addInstance(batch.addGeometry(box(T))); return batch; },
    정의(T, material) { material.defines = { OWN: 1 }; return new T.Mesh(box(T), material); },
  };
  const cut = renderer => { renderer.localClippingEnabled = true; };
  const check = (name, one) => {
    const make = T => [mesh(T, {}), one(T, { side: T.FrontSide }), one(T, { side: T.BackSide }), one(T, { side: T.FrontSide, map: picture(T) })];
    assert.deepEqual([film(THREE, make, cut).count, film(three, make, cut).count], [4, 4], name);
  };
  for (const [name, more] of Object.entries(values)) check(name, (T, given) => mesh(T, { ...given, ...more(T) }));
  for (const [name, shape] of Object.entries(shapes)) check(name, (T, given) => shape(T, new T.MeshDepthMaterial(given)));
});

/** 재질 셋의 값: 앞면, 뒷면, 그림이 있는 앞면. */
const trio = T => [{ side: T.FrontSide }, { side: T.BackSide }, { side: T.FrontSide, map: picture(T) }];
/** 표시가 없는 `onBeforeCompile` 로 덧댄 재질 셋. */
const patched = (T, key, change) => trio(T).map(given => {
  const one = mesh(T, given);
  one.material.onBeforeCompile = change; one.material.customProgramCacheKey = () => key;
  return one;
});

test('표시한 두 깊이(그리는 끝, 무너진 조각)는 서로 나누고, 저마다 하나를 쓴다', async t => {
  const three = await built(t), table = poseTable(1), make = T => {
    const root = new T.Group(), pieces = trio(T).map(given => new T.Mesh(box(T), Object.assign(depthOf(table), given)));
    root.add(...trio(T).map(given => mesh(T, given))); limitReach(root);
    return [mesh(T, {}), root, ...pieces];
  };
  const after = film(three, make);
  assert.deepEqual([film(THREE, make).count, after.count], [7, 3]);
  assert.equal(after.texts.filter(text => text.includes('> drawEnd')).length, 1);
  assert.equal(after.texts.filter(text => text.includes('takePiece();')).length, 1);
});

test('그리는 끝은 안전한 깊이에만 표시를 잇는다', async t => {
  const three = await built(t), reached = (T, material) => { const one = new T.Mesh(box(T), material); limitReach(one); return one; }, own = THREE.MeshDepthMaterial.prototype.onBeforeCompile;
  const odd = given => Object.assign(new THREE.MeshDepthMaterial(given), { onBeforeCompile() {} }), safe = Object.assign(new THREE.MeshDepthMaterial(), { onBeforeCompile: Object.assign(() => {}, { plainDepth: true }) });
  const marks = [new THREE.MeshDepthMaterial(), safe, odd(), new THREE.MeshStandardMaterial()].map(material => reached(THREE, material).material.onBeforeCompile.plainDepth === true);
  assert.deepEqual(marks, [true, true, false, false]);
  assert.equal(THREE.MeshDepthMaterial.prototype.onBeforeCompile, own);
  assert.equal(own.plainDepth, undefined);
  const strange = T => trio(T).map(given => reached(T, odd(given)));
  assert.deepEqual([film(THREE, strange).count, film(three, strange).count], [3, 3], '모르는 함수를 감싼 것');
  const holed = T => trio(T).map(given => reached(T, new T.MeshDepthMaterial({ ...given, alphaTest: .5 })));
  assert.deepEqual([film(THREE, holed).count, film(three, holed).count], [3, 3], '표시가 있어도 버리는 화소가 있는 것');
});

test('모르는 함수는 무해해 보여도 부르는 횟수, 받는 값, 셰이더의 글까지 원래와 같다', async t => {
  const three = await built(t), lines = {
    '빈 함수': () => {},
    '자리만 옮기는 글': shader => { shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += 1.;'); },
    '면의 정의': shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef FLIP_SIDED\ndiscard;\n#endif'); },
    '그림의 색': shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <logdepthbuf_fragment>', 'if (diffuseColor.r < .5) discard;'); },
    '조각 속의 정의': shader => { shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <beginnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>'); },
    '함수가 읽는 값': shader => { if (shader.map) shader.fragmentShader += '\n// 그림'; },
    '더한 정의': shader => { shader.defines = { OWN: 1 }; },
  };
  for (const [name, change] of Object.entries(lines)) {
    const shot = T => {
      const calls = [], picked = film(T, given => patched(given, name, shader => { calls.push([shader.map, shader.mapUv, shader.doubleSided, shader.flipSided]); change(shader); }));
      return { ...picked, calls };
    };
    const before = shot(THREE), after = shot(three);
    assert.deepEqual([before.count, after.count], [3, 3], name);
    assert.equal(before.calls.length, 3, name);
    assert.deepEqual(after.calls, before.calls, name);
    assert.deepEqual(after.texts, before.texts, name);
  }
});

test('색이 있는 물체를 이어 그려도 셰이더를 다시 고르지 않는다', async t => {
  const three = await built(t);
  let asked = 0;
  const { again } = film(three, T => {
    const list = [crowd(T, {}, true), mesh(T, {}, box(T, 4))];
    list[1].material.vertexColors = true;
    for (const { material } of list) material.customProgramCacheKey = () => { asked++; return 'counted'; };
    return list;
  });
  const first = asked;
  assert.ok(first >= 2);
  again(); again();
  assert.equal(asked, first);
});

/** 빛과 그림자가 있는 장면(참)과 없는 장면(거짓)을 `order` 대로 한 렌더러로 그린다. 장면마다 재질을 새로 만든다.
 * `counts` 는 장면마다 그린 뒤의 셰이더 수, `draws` 는 드로우콜마다 그때의 명령과 셰이더가 쥔 유니폼 값이다. */
function turns(three, make, order) {
  const gl = makeGl(), texts = [], log = gl.log = [];
  gl.shaderSource = (shader, text) => { texts.push(text); shader.text = text; };
  const renderer = new three.WebGLRenderer({ canvas: gl.canvas, context: gl }), camera = new three.PerspectiveCamera(50, 2, .5, 500), scenes = [];
  camera.position.z = 20;
  renderer.shadowMap.enabled = renderer.localClippingEnabled = true;
  const counts = order.map(lit => {
    const scene = new three.Scene();
    if (lit) { const sun = new three.DirectionalLight(); sun.castShadow = true; sun.position.set(5, 20, 5); scene.add(sun, new three.HemisphereLight(), new three.PointLight()); }
    scene.add(...make(three)); scenes.push(scene);
    renderer.render(scene, camera);
    return renderer.info.programs.length;
  });
  const held = new Map(), draws = [];
  let program, state = [];
  for (const line of log) {
    const value = line.match(/^uniform\w+\(#(\d+):([^,]+),(.*)\)$/), used = line.match(/^useProgram\(#(\d+)\)$/);
    if (value) { if (!held.has(value[1])) held.set(value[1], new Map()); held.get(value[1]).set(value[2], value[3]); }
    else if (used) [, program] = used;
    else if (/^(cullFace|frontFace|enable|disable|depthFunc|depthMask|colorMask)\(/.test(line)) state.push(line);
    else if (/^draw(Arrays|Elements)/.test(line)) { draws.push([state, line, [...held.get(program)].sort(([a], [b]) => a < b ? -1 : 1)]); state = []; }
  }
  for (const scene of [...scenes, ...scenes]) renderer.render(scene, camera);
  return { counts, draws, texts, later: renderer.info.programs.length };
}
const orders = { '빛이 있는 장면부터': [true, false], '빛이 없는 장면부터': [false, true] };

test('기본 깊이와 표시한 깊이는 빛과 그림자가 있든 없든 셰이더 하나를 쓰고, 그리는 명령과 값은 원래와 같다', async t => {
  const three = await built(t), table = poseTable(1), make = T => {
    const far = mesh(T, {}); limitReach(far);
    return [mesh(T, {}), crowd(T, {}, false), new T.Mesh(box(T), depthOf(table)), far];
  };
  for (const [name, order] of Object.entries(orders)) {
    const before = turns(THREE, make, order), after = turns(three, make, order);
    assert.deepEqual([before.counts, after.counts, after.later], [[4, 8], [4, 4], 4], name);
    assert.equal(before.draws.length, 8, name);
    assert.deepEqual(after.draws, before.draws, name);
    // 원래 three.js 가 두 번 엮던 글은 정의 줄만 다르고 남는 코드가 같다. 하나로 묶은 글의 코드도 그것이다.
    const code = ({ texts }) => texts.map(text => live(text).code.split('\n').map(line => line.trim()).filter(Boolean).join('\n')), old = code(before);
    assert.equal(old.length, 16, name);
    assert.deepEqual(old.slice(8), old.slice(0, 8), name);
    assert.deepEqual(code(after), old.slice(0, 8), name);
  }
});

test('빛을 받는 재질과 묶지 않는 깊이는 빛과 그림자의 수가 다르면 원래처럼 가른다', async t => {
  // 글은 깊이 항목만 뺀 빌드와 견준다. 일반 재질의 글은 다른 항목과 공용 값 묶음 때문에 원래 three.js 와 다르다.
  const three = await built(t), base = await built(t, edits.filter(edit => !depthEdits.includes(edit))), kinds = {
    '빛을 받는 재질': T => new T.Mesh(box(T), new T.MeshStandardMaterial()), '빛을 받지 않는 재질': T => new T.Mesh(box(T), new T.MeshBasicMaterial()),
    alphaTest: T => mesh(T, { alphaTest: .5 }), 투명: T => mesh(T, { transparent: true }), '다른 포장': T => mesh(T, { depthPacking: T.RGBADepthPacking }),
    '자르는 면': T => mesh(T, { clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 5)] }),
    '모르는 함수': T => { const one = mesh(T, {}); one.material.onBeforeCompile = () => {}; return one; },
    뼈대(T) {
      const shape = box(T), count = shape.attributes.position.count, bone = new T.Bone();
      shape.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(count * 4), 4)); shape.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(count * 4).fill(.25), 4));
      const skin = new T.SkinnedMesh(shape, new T.MeshDepthMaterial()); skin.add(bone); skin.bind(new T.Skeleton([bone])); return skin;
    },
  };
  for (const [kind, one] of Object.entries(kinds)) for (const [name, order] of Object.entries(orders)) {
    const [original, before, after] = [THREE, base, three].map(T => turns(T, given => [one(given)], order));
    assert.deepEqual([original.counts, before.counts, after.counts], [[1, 2], [1, 2], [1, 2]], `${kind}, ${name}`);
    assert.deepEqual(after.texts, before.texts, `${kind}, ${name}`);
  }
});

test('그림자 지도의 깊이도 물체와 인스턴스마다 셰이더 하나를 쓴다', async t => {
  const three = await built(t), prepare = (renderer, scene, T) => {
    renderer.shadowMap.enabled = true;
    const sun = new T.DirectionalLight(); sun.castShadow = true; sun.position.set(5, 20, 5); scene.add(sun);
  };
  const make = T => {
    const list = [T.FrontSide, T.BackSide, T.DoubleSide].flatMap(side => [null, picture(T)].map(map => new T.Mesh(box(T), new T.MeshStandardMaterial({ side, map }))));
    for (const coloured of [false, true]) { const many = new T.InstancedMesh(box(T), new T.MeshStandardMaterial(), 2); if (coloured) many.setColorAt(0, new T.Color('#fa3')); list.push(many); }
    // 로딩의 준비(program-ready.js 의 withOwnShadow)처럼 물체마다 그림자의 셰이더를 다시 고른다.
    for (const one of list) { one.castShadow = true; one.onBeforeShadow = (...given) => { given[5].needsUpdate = true; }; }
    return list;
  };
  assert.deepEqual([film(THREE, make, prepare).depth, film(three, make, prepare).depth], [8, 2]);
});
