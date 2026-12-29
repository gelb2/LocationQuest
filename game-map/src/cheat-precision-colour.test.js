// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { openLowWalls, paintOf } from './cheat/gate/precision-colour-acts.js';
import { clashes, switchOf } from './cheat/parts/kinds.js';
import { bare, calls, declarations } from './cheat/parts/precision.js';
import { lowerColours, paints } from './cheat/parts/precision-colour.js';
import { solidOf } from './world-real/cover-split.js';
import { groundOf } from './world-real/materials.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { stagesOf } from './world-real/stage-paint.js';

// 창 그림은 캔버스에 그리므로 빈 캔버스를 둔다. 셰이더의 글은 게임의 것 그대로다.
const paper = { scale() {}, fillRect() {}, getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) };
const { mergedSkinMaterial } = await import('./world-real/factory/facade-skin.js');

const box = value => ({ value }), picture = () => Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }), layers = () => Object.assign(new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2), { needsUpdate: true });
/** 게임이 만드는 땅, 젖은 물가, 서울 벽. */
function materials(tiled = false) {
  const plan = () => ({ texture: box(picture()), area: box(new THREE.Vector4(0, 0, 1, 1)), paved: box(picture()), plan: box(picture()), planTexel: box(1) });
  const ground = groundOf({ groundOptions: { map: picture(), normalMap: picture(), vertexColors: true }, detail: picture(), turf: { map: picture(), normalMap: picture(), roughnessMap: picture() }, wet: box(0) }, plan(), plan(), undefined, undefined, { tiled });
  return { ...ground, wall: mergedSkinMaterial({ ids: ['a', 'b'], colorArray: layers(), dataArray: layers(), mean: [new THREE.Vector3(), new THREE.Vector3()] }, picture()) };
}
const compiled = material => { const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader, {}); return shader; };
/** 재질마다 [원래 글, 낮춘 글, 낮추는 표]. */
const texts = () => { const all = materials(); return Object.entries(all).map(([name, material]) => { const paint = paints[paintOf(material)], { fragmentShader } = compiled(material); return { name, own: fragmentShader, low: lowerColours(fragmentShader, paint), paint }; }); };
/** 정밀도를 적지 않은 선언은 기본 정밀도인 highp 다. */
const levels = text => { const out = new Map(); for (const { said = 'highp', names } of declarations(text)) for (const [name] of names) out.set(name, (out.get(name) ?? new Set()).add(said)); return name => [...out.get(name) ?? []].join('+'); };

test('정밀도를 적는 낱말과 나눈 선언 말고는 원래 셰이더와 한 글자도 다르지 않다', () => {
  for (const { name, own, low, paint } of texts()) {
    assert.notEqual(low, own, name);
    let back = low.replaceAll('mediump ', '');
    for (const [from, to] of paint.swaps().reverse()) { const plain = to.replaceAll('mediump ', ''); assert.equal(back.split(plain).length, 2, name + ' ' + from); back = back.replace(plain, () => from); }
    assert.equal(back, own, name);
    assert.doesNotMatch(low, /mediump (?!(?:float|vec[234]|sampler2D|sampler2DArray)\s+\w)/, name + ' 정밀도 뒤에는 형식과 이름이 온다');
    assert.doesNotMatch(low, /precision\s+mediump/, name + ' 기본 정밀도는 highp 다');
  }
});
test('색과 거칠기, 섞는 비율은 mediump, 좌표와 미분, 해시, 문턱이 좁은 평면도, 법선, 쌓는 빛은 highp 다', () => {
  const [terrain, bank, wall] = texts().map(({ low }) => levels(low));
  for (const [each, low, high] of [
    [terrain, 'albedo grass asphalt tone surface diffuseColor green paved wet damp way street coverage terrainPatch clumps turfRough', 'local meters controlUv farUv spill across down farStep nearStep layer yard plan soft perPixel landDistance turfUv turfStep coverageAt patchAt wide row block id pick slab course vViewPosition groundNormal surfaceNormal greenNormal terrainHeight totalEmissiveRadiance flare totalDiffuse outgoingLight plain plainEnds lines grainAt grainAcross grainDown bumpAt bumpAcross bumpDown'],
    [bank, 'albedo locallyWet shorelinePatch', 'meters moistureAtBank layer'],
    [wall, 'target wallCol frameCol wallTexel paint pane cover grime roughnessFactor metalnessFactor diffuseColor', 'uv pixel cell slide deep shifted uvBay paneAt roomShift wallAt windowPixel windowCell wallKey wallMark wallNumber recessed finAt layer fc fd broad mean tenant kind fold shade metres perWall room bounds sill foot storeyAt seam vTint vTrim vRim vSkin vViewPosition totalEmissiveRadiance mapN q0 q1 N outgoingLight'],
  ]) {
    for (const name of low.split(' ')) assert.equal(each(name), 'mediump', name);
    for (const name of high.split(' ')) assert.equal(each(name), 'highp', name);
  }
});
test('조각 지면 네 종류는 거리와 물 경계, 이음매와 자갈을 가르는 식을 보존한다', () => {
  const all = materials(true);
  for (const name of ['terrain', 'terrainSolid', 'terrainPlain', 'terrainSolidPlain']) {
    const material = all[name], { fragmentShader: own } = compiled(material), low = lowerColours(own, paints.ground), at = levels(low);
    assert.equal(paintOf(material), 'ground');
    assert.notEqual(low, own, name);
    for (const value of ['plainEnds', 'plain', 'lines', 'perPixel', 'grainAt', 'grainAcross', 'grainDown', 'bumpAt', 'bumpAcross', 'bumpDown', 'plan', 'layer', 'yard']) assert.equal(at(value), 'highp', value);
    for (const value of ['close', 'clumps', 'turfRough', 'albedo', 'roughnessFactor']) assert.equal(at(value), 'mediump', value);
    assert.equal(low.includes('const float plain = 1.;'), name.endsWith('Plain'));
    assert.equal(low.includes('if (layer.r > .68 && terrainHeight > .02) discard;'), !name.includes('Solid'));
    assert.match(low, /float perPixel = max\(length\(across\), length\(down\)\), lines = 1\. - smoothstep\(\.03, \.22, perPixel\); mediump float close = lines \* \(1\. - plain\);/);
    assert.match(low, /mediump float lane, mediump float close, float lines\)/);
    assert.match(low, /asphaltColor\(terrainDetail, meters, across, down, yard\.b, close, lines\)/);
    const changed = own.replace('float close, float lines)', 'float close, float other)');
    assert.notEqual(changed, own);
    assert.equal(lowerColours(changed, paints.ground), changed);
  }
});
test('낮춘 값은 그림 좌표, 화면 미분, 해시, 거듭제곱, 버리는 조건에 들어가지 않는다', () => {
  for (const { name, low } of texts()) {
    const { code } = bare('#define USE_MAP\n' + low), at = levels(low), lowered = text => [...text.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)].map(([word]) => word).filter(word => at(word).includes('mediump'));
    let seen = 0;
    for (const [call, open, end] of calls(code)) if (/^(?:texture|dFd[xy]$|fwidth$|pow$|paneNoise$|planned$|recess$)/.test(call) && !/\bvec2 (?:closeUv|within)\b/.test(code.slice(open, end))) { seen++; const given = code.slice(open + 1, end); assert.deepEqual(lowered(call.startsWith('texture') ? given.slice(given.indexOf(',')) : given), [], `${name} ${call}${code.slice(open, end + 1)}`); }
    for (const [line] of code.matchAll(/[^\n;{}]*\bdiscard\b/g)) assert.deepEqual(lowered(line), [], name + line);
    for (const [line] of code.matchAll(/fract\(sin[^\n]*/g)) assert.deepEqual(lowered(line.slice(0, line.indexOf(';'))), [], name + line);
    assert.ok(seen > 25, name + ' ' + seen);
  }
});
test('전차를 가린 벽을 버리는 셈은 낮추지 않는다', () => {
  const { wall } = materials(), hidden = cameraOcclusion(new THREE.MeshStandardMaterial());
  hidden.add(Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), wall), { name: 'Building walls' }));
  const { fragmentShader } = compiled(wall), low = lowerColours(fragmentShader, paints.walls);
  assert.match(fragmentShader, /coverWhole > screenDither\(\)/); assert.notEqual(low, fragmentShader);
  const part = text => text.slice(text.indexOf('if (coverOn'), text.indexOf('#include <alphahash_fragment>'));
  assert.ok(part(low).includes('float cover = 0.;')); assert.equal(part(low), part(fragmentShader));
});
test('가까운 벽과 가림용 사본만 낮추고 준비와 실행 모두 먼 단계와 절단 조각을 건너뛴다', t => {
  const { wall } = materials(), cover = cameraOcclusion(undefined, new Set([wall])), solid = solidOf(wall), stages = stagesOf(wall);
  stages.refresh(1);
  const sent = [], renderer = { renderBufferDirect: (_c, _s, _g, material) => sent.push(material) };
  let count = 0;
  const gate = openLowWalls({ renderer, count: () => count++ });
  t.after(() => { gate.close(); cover.dispose(); wall.dispose(); });
  const pass = (material, group = null, object = {}, geometry = {}) => renderer.renderBufferDirect({}, {}, geometry, material, object, group);
  const untouched = () => {
    sent.length = 0;
    const far = stages.all();
    for (const material of far) pass(material);
    pass(wall, { stage: 1 }); pass(wall, { stage: 2 }); pass(wall, null, { sheaves: [] }); pass(wall, null, {}, { userData: { cutSlot: true } });
    assert.deepEqual(sent.map(item => item.id), [...far, wall, wall, wall, wall].map(item => item.id));
    assert.equal(count, 0);
  };
  gate.ready(); untouched();
  const stop = gate.start();
  untouched();
  for (const material of [wall, solid]) {
    pass(material, { stage: 0 });
    assert.notEqual(sent.at(-1), material);
    const low = compiled(sent.at(-1)).fragmentShader;
    assert.match(low, /mediump vec4 wallTexel/);
    assert.equal(low.includes('coverWhole > screenDither()'), material === wall);
  }
  assert.equal(count, 2);
  assert.equal(gate.has(), true);
  stop();
  pass(wall, { stage: 0 });
  assert.equal(sent.at(-1).id, wall.id);
});
test('글이 달라진 판에서는 아무것도 고치지 않는다', () => {
  for (const { own, paint } of texts()) {
    const [[first]] = paint.swaps(), gone = own.replace(first, ''), mixed = own.replace(/(float|vec4) (contact|wearK) =/, '$1 stranger = 0., $2 =');
    assert.equal(lowerColours(gone, paint), gone);
    assert.notEqual(mixed, own); assert.equal(lowerColours(mixed, paint), mixed);
  }
});

/** three.js 가 실제로 엮는 땅과 벽. 셰이더의 글을 돌려주는 빈 WebGL2 에 그린다. */
function stage() {
  const gl = makeGl(), attach = gl.attachShader;
  gl.attachShader = (program, shader) => { (program.shaders ??= []).push(shader); attach(program, shader); };
  const renderer = new THREE.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 2, .5, 3000), own = materials(), counts = {}, acts = new Set();
  renderer.shadowMap.enabled = true;
  const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(16, 16);
  scene.add(sun, new THREE.HemisphereLight('#cde', '#543', 1));
  const shape = new THREE.PlaneGeometry(2, 2), corners = shape.attributes.position.count;
  for (const [name, size] of [['color', 3], ['bankMoisture', 1], ['rim', 3], ['skin', 4], ['tint', 4], ['trim', 4]]) shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(corners * size), size));
  for (const material of Object.values(own)) { const mesh = new THREE.Mesh(shape, material); mesh.position.z = -5; mesh.receiveShadow = true; scene.add(mesh); }
  const other = new THREE.Mesh(shape, new THREE.MeshStandardMaterial()); other.position.z = -6; scene.add(other);
  const plain = renderer.renderBufferDirect, sent = [];
  renderer.renderBufferDirect = (...given) => { sent.push({ material: given[3], object: given[4], colour: given[3].colorWrite, depth: given[3].depthWrite }); return plain.apply(renderer, given); };
  const under = renderer.renderBufferDirect, lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); }, frame = () => { sent.length = 0; renderer.render(scene, camera); return sent.filter(({ material }) => !material.isMeshDepthMaterial); };
  const programs = () => renderer.info.programs.filter(({ type }) => type === 'MeshStandardMaterial').map(({ program }) => program.shaders.map(({ text }) => text));
  return { renderer, under, lean, turn, frame, own, counts, programs };
}
/** 같은 괄호 안에서 두 번 선언한 이름. 하나라도 있으면 셰이더가 엮이지 않는다. 함수의 인자는 보지 않는다. */
function twice(code) {
  const found = [], scopes = [new Set()], made = new Map(declarations(code).map(({ at, names }) => [at, names]));
  let round = 0;
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '(') round++; else if (code[i] === ')') round--; else if (code[i] === '{') scopes.push(new Set()); else if (code[i] === '}') scopes.pop();
    if (made.has(i) && !round) for (const [name] of made.get(i)) { if (scopes.at(-1).has(name)) found.push(name); scopes.at(-1).add(name); }
  }
  return found;
}
test('three.js 가 엮은 글에서 괄호의 짝이 맞고 이름이 겹치지 않으며, 두 단계가 함께 쓰는 유니폼의 정밀도가 같다', () => {
  const { turn, frame, programs } = stage();
  frame(); const before = new Set(programs().map(([, fragment]) => fragment));
  turn('lowGround', 'lowWalls'); frame();
  const made = programs().filter(([, fragment]) => !before.has(fragment));
  assert.equal(made.length, 3);
  for (const [vertex, fragment] of made) {
    const { code } = bare(fragment), depth = { '(': 0, '{': 0, '[': 0 }, pair = { ')': '(', '}': '{', ']': '[' };
    for (const sign of code) if (sign in depth) depth[sign]++; else if (pair[sign]) assert.ok(--depth[pair[sign]] >= 0);
    assert.deepEqual(Object.values(depth), [0, 0, 0]);
    assert.match(code, /precision highp float;/); assert.doesNotMatch(code, /#include/);
    const uniforms = text => new Map([...bare(text).code.matchAll(/\buniform\s+(?:(highp|mediump|lowp)\s+)?(\w+)\s+([^;{]+);/g)].flatMap(([, said = 'highp', , list]) => list.split(',').map(name => [name.trim().match(/^\w+/)[0], said]))), other = uniforms(vertex);
    let shared = 0;
    for (const [name, said] of uniforms(fragment)) if (other.has(name)) { shared++; assert.equal(said, other.get(name), name); }
    assert.ok(shared > 0);
    assert.deepEqual(twice(code), []);
  }
});
test('켜면 땅이나 벽만 낮춘 재질로 보내고, 끄면 원래 재질과 처음의 글이다', () => {
  const { turn, frame, own, counts, programs } = stage(), chunks = { ...THREE.ShaderChunk }, first = frame().map(({ material }) => material), before = programs();
  turn('lowGround');
  const ground = frame().map(({ material }) => material), swapped = first.filter((material, i) => ground[i] !== material);
  assert.deepEqual(new Set(swapped), new Set([own.terrain, own.wetBank])); assert.deepEqual(counts, { lowGround: 2 });
  turn('lowWalls');
  const walls = frame().map(({ material }) => material);
  assert.deepEqual(first.filter((material, i) => walls[i] !== material), [own.wall]); assert.deepEqual(counts, { lowGround: 2, lowWalls: 1 });
  turn();
  assert.deepEqual(frame().map(({ material }) => material), first); assert.deepEqual(counts, { lowGround: 2, lowWalls: 1 });
  assert.deepEqual(programs().slice(0, before.length), before); assert.deepEqual({ ...THREE.ShaderChunk }, chunks);
  assert.doesNotMatch(before.flat().join(), /mediump/);
});
test('켜기 전에 한 번 엮을 때는 색도 깊이도 적지 않고, 켠 뒤에는 새로 엮지 않는다', () => {
  const { lean, turn, frame, own, programs, counts } = stage();
  frame(); lean.ready(new Set(['lowGround', 'lowWalls']));
  const warm = frame().filter(({ colour, depth }) => !colour && !depth);
  assert.equal(warm.length, 3); assert.deepEqual(counts, {});
  assert.equal(frame().filter(({ colour }) => !colour).length, 0, '물체마다 한 번뿐이다');
  const made = programs().length;
  turn('lowGround', 'lowWalls');
  const drawn = frame().filter(({ material }) => !Object.values(own).includes(material));
  assert.equal(drawn.filter(({ colour, depth }) => colour && depth).length, 4); assert.equal(programs().length, made);
});
test('재질을 지우면 쌍둥이도 지우고, 닫으면 보내는 함수를 되돌린다', () => {
  const { lean, turn, frame, own, renderer, under } = stage(), gone = [];
  turn('lowGround', 'lowWalls');
  for (const { material } of frame()) if (material.addEventListener && material.customProgramCacheKey().includes('lq-cheat')) material.addEventListener('dispose', () => gone.push(material));
  own.terrain.dispose(); assert.equal(gone.length, 1);
  lean.close(); assert.equal(gone.length, 3); assert.equal(renderer.renderBufferDirect, under);
});
test('스위치 둘은 따로 켜고, 같은 셰이더를 고치는 것과는 함께 켜지 않는다', () => {
  assert.deepEqual([switchOf('precision.ground').acts, switchOf('precision.walls').acts], [['lowGround'], ['lowWalls']]);
  assert.deepEqual(clashes(['precision.ground', 'precision.walls']), []);
  for (const pair of [['precision.ground', 'precision'], ['precision.ground', '10.edge'], ['precision.ground', '10.bare'], ['precision.ground', 'cheap.ground'], ['precision.walls', 'precision'], ['precision.walls', 'wall.pow'], ['precision.walls', 'walls.skip'], ['precision.walls', '9']]) assert.equal(clashes(pair).length, 1, pair.join());
});
