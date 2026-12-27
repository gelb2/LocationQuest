import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as THREE from 'three';
import { coreOnly, solid } from './cheat/gate/cloud-core.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { switchOf } from './cheat/parts/kinds.js';

// 구름의 재질은 게임의 것 그대로 만들고, 소리와 피해를 맡은 모듈만 빈 것으로 바꾼다.
const blank = 'data:text/javascript,' + encodeURIComponent('export const audio = {}, spawnImpactExplosion = () => {}, enemies = [], crushedWrecks = [], damageEnemy = () => {}, concreteDebris = [], fracturedChunks = [], damageBuilding = () => {};');
const hook = registerHooks({ resolve: (id, context, next) => context.parentURL?.endsWith('/battle/rods.js') && /(?:audio\/index|effects\/spawn|enemies\/assets|enemies\/combat|world\/buildings)\.js$/.test(id) ? { shortCircuit: true, url: blank } : next(id, context) });
after(() => hook.deregister());
globalThis.location ??= { search: '?battle' };
const { makeRods } = await import('./battle/rods.js');
const box = value => ({ value });

/** 구름이 든 장면과, 보낸 재질과 그때의 상태를 남기는 그리개. */
function stage() {
  const scene = new THREE.Scene(), rods = makeRods({ shared: { sun: box(new THREE.Vector3(0, 1, 0)), day: box(1), cloud: box(null) }, noise: null }), sent = [], counts = {}, acts = new Set();
  scene.add(...rods.meshes);
  const renderBufferDirect = (_camera, _from, geometry, material, object) => sent.push({ material, geometry, object, color: material.colorWrite, depth: material.depthWrite, back: material.polygonOffset, test: material.depthTest, func: material.depthFunc });
  const renderer = { renderBufferDirect, render() {} };
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  const send = (object, from = scene) => { renderer.renderBufferDirect({}, from, object.geometry, object.material, object, null); return sent.splice(0); };
  return { scene, rods, renderer, renderBufferDirect, lean, turn, send, counts, cloud: rods.meshes.find(({ name }) => name === 'Rod cloud'), beam: rods.meshes.find(({ name }) => name === 'Rod beam') };
}

test('깊이만 적는 글은 짙기를 원래 구름과 똑같이 셈하고, 원래 구름이 버리는 화소는 적지 않는다', () => {
  const own = stage().cloud.material.fragmentShader, core = coreOnly(own), dense = text => text.match(/float a = [^;]+;/)[0];
  assert.equal(dense(core), dense(own));
  assert.ok(core.length < own.length / 2 && core.endsWith(`if (a <= ${solid}) discard;\n}`) && !core.includes('glow'));
  const [, by, base] = own.match(/if \(a <= grain \* ([.\d]+) \+ ([.\d]+)\) discard;/).map(Number);
  assert.ok(solid > by + base, '점의 문턱이 가장 높은 화소에서도 원래 구름이 남기는 짙기');
  assert.equal(coreOnly(own + '\n// ' + own), own + '\n// ' + own, '글이 달라진 판은 고치지 않는다');
});
test('켜면 구름마다 가운데를 깊이에만 먼저 적고 원래 재질을 그대로 그린다. 기둥과 그림자는 건드리지 않는다', () => {
  const { cloud, beam, turn, send, counts, lean } = stage(), own = cloud.material;
  assert.equal(lean.has('cloudCore'), true);
  assert.deepEqual(send(cloud).map(({ material }) => material === own), [true]);
  turn('cloudCore');
  const [core, whole] = send(cloud);
  assert.deepEqual([core.color, core.depth, core.back, core.test, core.func, core.geometry === cloud.geometry, core.object === cloud], [false, true, true, true, own.depthFunc, true, true]);
  assert.deepEqual([core.material.vertexShader === own.vertexShader, core.material.uniforms === own.uniforms, core.material.fragmentShader === coreOnly(own.fragmentShader)], [true, true, true]);
  assert.deepEqual([whole.material === own, whole.color, whole.depth, whole.back, counts.cloudCore], [true, true, true, false, 1]);
  assert.equal(send(cloud)[0].material, core.material, '재질마다 하나');
  assert.equal(send(beam).length, 1);
  assert.equal(send(cloud, null).length, 1);
  turn();
  assert.deepEqual([send(cloud).length, counts.cloudCore], [1, 2]);
});
test('타격이 시작되기 전에 다른 것을 그릴 때 아무것도 적지 않고 한 번 엮는다', () => {
  const { lean, beam, cloud, send, counts } = stage();
  lean.ready(new Set(['cloudCore']));
  const [warm, plain] = send(beam);
  assert.deepEqual([warm.object === cloud, warm.color, warm.depth, plain.object === beam, counts.cloudCore], [true, false, false, true, undefined]);
  assert.equal(send(beam).length, 1);
});
test('구름이 없는 판에서는 켤 수 없고, 닫으면 보내는 함수를 되돌리고 만든 재질을 지운다', () => {
  const { lean, turn, send, cloud, scene, rods, renderer, renderBufferDirect } = stage();
  let gone = 0;
  turn('cloudCore');
  send(cloud)[0].material.addEventListener('dispose', () => gone++);
  lean.close();
  assert.deepEqual([gone, renderer.renderBufferDirect === renderBufferDirect, switchOf('cloud.core').acts], [1, true, ['cloudCore']]);
  scene.remove(...rods.meshes);
  assert.equal(lean.has('cloudCore'), false);
});
