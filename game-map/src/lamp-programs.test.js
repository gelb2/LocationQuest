// 정본: [공용 값 묶음](../../design/RENDERING-STRATEGY-CANON.md#공용-값-묶음)
// 빌드가 고친 three.js 로 점광이 없는 탐색과 다섯인 전투를 번갈아 그려, 셰이더를 함께 쓰는지와 값이 섞이지 않는지 본다.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { lighten } from '../tools/three-frame-cost.mjs';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { battleLamps, forgetLight, frameFloats, frameLight, shareFrame, skipNoLamps } from './world-real/frame-values.js';
import { staged, stagesOf } from './world-real/stage-paint.js';
import { farColour, farPlain } from './world-real/wall-far.js';

/** 빌드가 고친 three.js. 셰이더 조각은 지도가 고친 것을 옮겨 적는다. */
async function built(t) {
  const file = join(dirname(createRequire(import.meta.url).resolve('three')), 'three.module.js'), folder = mkdtempSync(join(tmpdir(), 'three-')), copy = join(folder, 'three.mjs');
  t.after(() => rmSync(folder, { recursive: true }));
  writeFileSync(copy, lighten(readFileSync(file, 'utf8')).replaceAll('./three.core.js', pathToFileURL(join(dirname(file), 'three.core.js')).href));
  const three = await import(pathToFileURL(copy).href);
  Object.assign(three.ShaderChunk, THREE.ShaderChunk);
  for (const name of ['standard', 'physical', 'lambert', 'basic']) for (const stage of ['vertexShader', 'fragmentShader']) three.ShaderLib[name][stage] = THREE.ShaderLib[name][stage];
  return three;
}
/** 재질마다 물체 하나를 둔 장면. `draw(n)` 은 점광 n개를 켜고 한 장을 그린 뒤 셰이더의 수를 준다. `share` 가 거짓이면 공용 값 묶음을 달지 않은 렌더러다.
 * `settle(n)` 은 빛을 받지 않는 재질과 그림자까지 셰이더를 다시 고르게 한다. three.js 는 빛이 달라져도 이 둘의 셰이더를 스스로 다시 고르지 않고, 그림자는 앞 장의 빛으로 고른다. */
function stage(t, three, materials, { sunlit = true, share = true } = {}) {
  const gl = makeGl(), texts = [], sent = [], { bufferSubData } = gl;
  gl.shaderSource = (shader, text) => { texts.push(text); shader.text = text; };
  gl.bufferSubData = (...given) => { if (given[2]?.length === frameFloats) sent.push([...given[2]]); bufferSubData(...given); };
  const renderer = new three.WebGLRenderer({ canvas: gl.canvas, context: gl }), shared = share ? shareFrame(renderer, 2) : undefined, scene = new three.Scene(), camera = new three.PerspectiveCamera(50, 2, .5, 500), box = new three.BoxGeometry(2, 2, 2);
  renderer.shadowMap.enabled = true;
  camera.position.z = 20;
  if (sunlit) { const sun = frameLight(new three.DirectionalLight()); sun.castShadow = true; sun.position.set(5, 20, 5); scene.add(sun); t.after(() => forgetLight(sun)); }
  scene.add(new three.HemisphereLight());
  const lamps = Array.from({ length: battleLamps }, (_, i) => { const lamp = frameLight(new three.PointLight('#fa8', 30 + i, 60, 2)); lamp.position.set(i, 3, 2); scene.add(lamp); return lamp; });
  t.after(() => lamps.forEach(forgetLight));
  for (const material of materials) {
    const mesh = material.isLineBasicMaterial ? new three.Line(box, material) : material.isPointsMaterial ? new three.Points(box, material) : new three.Mesh(box, material);
    mesh.castShadow = mesh.receiveShadow = Boolean(mesh.isMesh); scene.add(mesh);
  }
  const draw = count => { lamps.forEach((lamp, i) => { lamp.visible = i < count; }); renderer.render(scene, camera); return renderer.info.programs.length; };
  function settle(count) {
    draw(count);
    renderer.compile(scene, camera);
    // 로딩의 준비(program-ready.js 의 withOwnShadow)처럼 물체마다 그림자의 셰이더를 다시 고른다.
    scene.traverse(object => { if (object.isMesh) object.onBeforeShadow = (...given) => { given[5].needsUpdate = true; }; });
    return draw(count);
  }
  return { renderer, shared, texts, sent, draw, settle };
}
const plain = three => new three.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
const every = three => [new three.MeshStandardMaterial(), new three.MeshStandardMaterial({ vertexColors: true, transparent: true }), new three.MeshLambertMaterial(), new three.MeshBasicMaterial(), new three.LineBasicMaterial(), new three.PointsMaterial(), plain(three)];

test('탐색과 전투를 오가도 셰이더를 새로 엮지 않는다', async t => {
  const three = await built(t), { draw, settle, renderer, shared } = stage(t, three, every(three));
  draw(0);
  const first = settle(0);
  assert.ok(first >= 7);
  assert.deepEqual([battleLamps, 0, battleLamps].map(draw), [first, first, first]);
  assert.deepEqual([battleLamps, 0, battleLamps].map(settle), [first, first, first], '빛을 받지 않는 재질과 그림자');
  shared.dispose();
  assert.equal(renderer.pointLightSlots, undefined);
});

test('공용 값 묶음을 달지 않은 렌더러는 색 재질을 원래의 three.js 처럼 두 벌로 엮고, 그림자의 깊이는 하나를 다시 쓴다', async t => {
  const colours = ['LineBasicMaterial', 'MeshBasicMaterial', 'MeshLambertMaterial', 'MeshStandardMaterial', 'MeshStandardMaterial', 'PointsMaterial', 'ShaderMaterial'];
  const types = programs => programs.map(program => program.type).sort(), withDepth = many => [...colours, ...Array(many).fill('MeshDepthMaterial')].sort();
  // 원래 three.js 는 첫 장의 그림자를 빛을 세기 전에 그려 깊이가 하나 더 있다. 그 뒤로 점광이 없을 때 하나, 다섯일 때 하나를 엮는다.
  for (const [name, three, depthAlone, depthAdded] of [['원래', THREE, 2, 1], ['고친 판', await built(t), 1, 0]]) {
    const materials = every(three), { draw, settle, renderer } = stage(t, three, materials, { share: false }), all = () => [...renderer.info.programs];
    const own = () => materials.map(material => [...renderer.properties.get(material).programs.values()]);
    assert.equal(renderer.pointLightSlots, undefined, name);
    draw(0);
    const alone = settle(0), first = all(), firstOwn = own(), lit = materials.filter(material => material.isMeshStandardMaterial || material.isMeshLambertMaterial).length;
    assert.equal(lit, 3);
    assert.equal(alone, materials.length + depthAlone, name);
    assert.deepEqual(types(first), withDepth(depthAlone), name);
    assert.ok(draw(battleLamps) >= alone + lit, `${name}: 빛을 받는 재질은 그리기만 해도 갈린다`);
    const both = settle(battleLamps), second = all(), added = second.filter(program => !first.includes(program)), secondOwn = own();
    assert.equal(both, alone + materials.length + depthAdded, `${name}: ${alone} → ${both}`);
    assert.ok(first.every(program => second.includes(program)), `${name}: 앞서 엮은 셰이더가 그대로 남는다`);
    assert.deepEqual(types(added), withDepth(depthAdded), name);
    // 색 재질마다 앞의 셰이더를 그대로 두고 제 셰이더를 꼭 하나 더 쥔다.
    materials.forEach((material, i) => {
      assert.deepEqual([firstOwn[i].length, secondOwn[i].length], [1, 2], `${name}, ${material.type}`);
      assert.ok(secondOwn[i][0] === firstOwn[i][0] && added.includes(secondOwn[i][1]) && secondOwn[i][1].type === material.type, `${name}, ${material.type}`);
    });
    assert.equal(new Set(secondOwn.flat()).size, materials.length * 2, name);
    assert.equal(settle(0), both, name);
    const last = all();
    assert.ok(last.every(program => second.includes(program)), `${name}: 돌아와도 새로 엮지 않는다`);
    if (three !== THREE) {
      const depth = programs => programs.filter(program => program.type === 'MeshDepthMaterial'), [kept] = depth(first);
      for (const programs of [second, last]) assert.ok(depth(programs).length === 1 && depth(programs)[0] === kept, '그림자의 깊이는 같은 셰이더다');
    }
  }
});

test('화소 셰이더를 통째로 바꾸는 먼 벽도 점광을 묶음에서 읽어 셰이더 하나를 쓴다', async t => {
  const three = await built(t), picture = () => Object.assign(new THREE.DataTexture(new Uint8Array(16).fill(90), 2, 2), { needsUpdate: true });
  // 창이 있는 벽은 두 단계의 글이 다르고, 색 하나로 칠한 벽은 두 단계의 글이 같아 셰이더도 하나다.
  for (const [name, paint, many] of [['창이 있는 벽', farPlain(picture()), 2], ['색 하나로 칠한 벽', farColour(), 1]]) {
    const brick = staged(new THREE.MeshStandardMaterial({ map: picture() }), 'wall', paint), set = stagesOf(brick);
    set.refresh(1);
    const { draw, texts } = stage(t, three, [brick, set.pick(1, false), set.pick(2, false)]), first = draw(0), far = () => texts.filter(text => text.includes('#define RE_Direct directFar')).map(text => text.replace(/#define SHADER_NAME.*\n/, ''));
    assert.deepEqual([far().length, new Set(far()).size], [many, many], name);
    for (const text of texts) if (text.includes('frameLampCount > 0.')) assert.match(text, /#define FRAME_SURFACE/);
    assert.deepEqual([battleLamps, 0].map(draw), [first, first], name);
    assert.equal(far().length, many, name + ': 오간 뒤에도 새로 엮지 않는다');
  }
});

test('함께 쓰는 셰이더는 점광 다섯을 담고, 점광이 없는 그림에서는 되풀이 앞에서 건너뛴다', async t => {
  const three = await built(t), { draw, texts, sent } = stage(t, three, [new three.MeshStandardMaterial()]);
  draw(0);
  const surface = texts.filter(text => text.includes('frameLampCount > 0.'));
  assert.equal(surface.length, 1);
  const [text] = surface, skip = text.indexOf('if ( frameLampCount > 0. ) {');
  assert.ok(skip < text.indexOf('frameLamps[ 0 * 2 ]') && text.includes(`frameLamps[ ${battleLamps - 1} * 2 ]`) && !text.includes(`frameLamps[ ${battleLamps} * 2 ]`));
  draw(battleLamps); draw(0);
  assert.deepEqual(sent.map(values => values[19]), [0, battleLamps, 0]);
  const lit = sent[1].slice(36, 36 + battleLamps * 8);
  assert.ok(lit.some(Boolean));
  assert.ok(sent[2].slice(36, 100).every(value => value === 0), '전투에서 켠 빛이 남지 않는다');
});

test('점광의 수가 0과 다섯이 아니거나, 해가 없거나, 점광을 따로 받는 셰이더는 전처럼 가른다', async t => {
  const three = await built(t), standard = () => [new three.MeshStandardMaterial()];
  const two = stage(t, three, standard()), first = two.draw(0);
  assert.ok(two.draw(2) > first, '점광 둘');
  const dark = stage(t, three, standard(), { sunlit: false }), night = dark.draw(0);
  assert.ok(dark.draw(battleLamps) > night, '해가 없는 장면');
  const own = new three.ShaderMaterial({ lights: true, uniforms: three.UniformsUtils.clone(three.UniformsLib.lights), vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: '#include <common>\n#include <lights_pars_begin>\nvoid main() { gl_FragColor = vec4(ambientLightColor + float(NUM_POINT_LIGHTS), 1.); }' });
  const water = stage(t, three, [own]), before = water.draw(0);
  assert.equal(water.draw(battleLamps), before + 1, '물처럼 빛을 따로 받는 셰이더');
  assert.equal(water.draw(0), before + 1);
});

test('건너뛰는 줄은 점광의 되풀이만 감싸고, 셰이더의 글이 달라지면 멈춘다', () => {
  const text = THREE.ShaderChunk.lights_fragment_begin, guard = text.indexOf('frameLampCount > 0.');
  assert.equal(text.split('frameLampCount').length, 2);
  assert.ok(text.indexOf('PointLight pointLight;') < guard && guard < text.indexOf('i < NUM_POINT_LIGHTS'));
  assert.ok(text.indexOf('i < NUM_POINT_LIGHTS') < text.indexOf('NUM_SPOT_LIGHTS > 0 ) && defined'));
  assert.throws(() => skipNoLamps(''), /찾지 못했습니다/);
});
