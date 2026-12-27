// 정본: [재질의 모양](../../design/RENDERING-STRATEGY-CANON.md#재질의-모양)
import assert from 'node:assert/strict';
import test from 'node:test';
import { setFlagsFromString } from 'node:v8';
import * as T from 'three';
import { copyMaterial, followSource, mirroredNames, mirrorOf, readBeforeCompile, readMirror } from './world-real/material-mirror.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { solidOf } from './world-real/cover-split.js';
import { litTwin } from './battle/merge.js';

setFlagsFromString('--allow-natives-syntax');
const [sameShape, quick] = [new Function('a', 'b', 'return %HaveSameMap(a, b)'), new Function('a', 'return %HasFastProperties(a)')];
const patched = options => {
  const material = new T.MeshStandardMaterial(options), key = String(options.roughness);
  material.onBeforeCompile = () => {}; material.customProgramCacheKey = () => key;
  return material;
};
const mirror = material => mirrorOf(material, { id: 7, uuid: 'own', onBeforeCompile() {}, customProgramCacheKey: () => 'own' });

test('three 의 표준 재질과 기본 재질이 가진 값을 하나도 빠뜨리지 않고 옮긴다', () => {
  for (const material of [new T.MeshStandardMaterial(), new T.MeshBasicMaterial()]) {
    const names = new Set(mirroredNames(material));
    assert.deepEqual(Object.keys(material).filter(name => !names.has(name) && name !== 'isMaterial'), []);
    const own = mirror(material);
    for (const name of Object.keys(material)) if (name !== 'uuid') assert.equal(own[name], material[name], name);
    assert.equal(own.id, 7);
    assert.equal(own.uuid, 'own');
    assert.equal(own.constructor, material.constructor);
  }
});

test('다른 종류의 재질은 비추지 않는다', () => {
  for (const material of [new T.MeshPhysicalMaterial(), new T.SpriteMaterial(), new T.ShaderMaterial(), new T.MeshLambertMaterial()]) assert.equal(mirror(material), undefined);
});

test('원본에서 바뀐 값은 다시 읽을 때 옮겨지고 번호는 제 것이 남는다', () => {
  const material = new T.MeshStandardMaterial(), own = mirror(material), map = new T.Texture();
  Object.assign(material, { opacity: .4, transparent: true, map, emissiveIntensity: .2, alphaTest: .3, visible: false, defines: { A: 1 } });
  material.color = new T.Color(0x123456);
  material.needsUpdate = true;
  readMirror(own, material);
  for (const name of ['opacity', 'transparent', 'map', 'emissiveIntensity', 'alphaTest', 'visible', 'defines', 'color', 'version']) assert.equal(own[name], material[name], name);
  assert.equal(own.uuid, 'own');
});

test('그리지 않고 셰이더만 엮을 때도 비춘 재질은 원본의 지금 값을 갖는다', () => {
  const material = new T.MeshStandardMaterial(), own = mirror(material), seen = [], renderer = { compile(scene) { seen.push(own.roughness); return scene; } }, { compile } = renderer;
  followSource(own, material);
  const undo = readBeforeCompile(renderer);
  material.roughness = .25;
  assert.equal(renderer.compile('장면'), '장면');
  material.dispose();
  material.roughness = .75;
  renderer.compile();
  assert.deepEqual(seen, [.25, .25], '치운 원본은 더 읽지 않는다');
  undo();
  assert.equal(renderer.compile, compile);
});

test('쌍둥이를 만들어도 재질들의 모양은 하나로 남는다', () => {
  const cover = cameraOcclusion(new T.MeshStandardMaterial()), sources = [.1, .2, .3].map(roughness => patched({ roughness }));
  for (const material of sources) { const mesh = new T.Mesh(new T.BoxGeometry(), material); mesh.geometry.computeBoundingSphere(); cover.add(mesh, true, {}, 'a'); }
  const solids = sources.map(solidOf), lit = sources.map(litTwin), copies = sources.map(material => copyMaterial(material));
  for (const [name, list] of Object.entries({ 원본: sources, '버리지 않는 쌍둥이': solids, '불빛을 따르는 쌍둥이': lit, 사본: copies })) {
    assert.ok(list.every(quick), name + ' 의 값이 느린 자리에 있다');
    assert.ok(list.every(each => sameShape(each, list[0])), name + ' 의 모양이 갈라졌다');
  }
});

test('사본은 큰 userData 를 글자로 바꾸지 않고 원본의 것도 그대로 둔다', () => {
  const material = new T.MeshStandardMaterial(), heavy = { toJSON() { throw new Error('글자로 바꿨다'); } };
  material.userData = { heavy };
  const { userData } = material, own = copyMaterial(material);
  assert.equal(material.userData, userData);
  assert.notEqual(own.userData, userData);
  assert.equal(own.userData.heavy, heavy);
});
