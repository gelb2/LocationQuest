import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { samePaint } from './world-real/same-paint.js';
import { interiorMaterial } from './world-real/shop-interior.js';

const tile = (...paints) => {
  const group = new THREE.Group();
  for (const [name, material] of paints) { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.name = name; group.add(mesh); }
  return group;
};
const trims = roughness => new THREE.MeshStandardMaterial({ name: 'Shop trims', vertexColors: true, roughness });

test('조각마다 만든 같은 재질은 한 벌만 쓰고, 값이 다르면 그대로 둔다', () => {
  const owned = [], share = samePaint(material => owned.push(material)), first = tile(['Shop trims', trims(.9)]), second = tile(['Shop trims', trims(.9)]), other = tile(['Shop trims', trims(.78)]);
  for (const group of [first, second, other]) share(group);
  const [a, b, c] = [first, second, other].map(group => group.children[0].material.uuid);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(owned.length, 2, '남길 재질 수');
});

test('지도에 붙은 뒤 거리 처리가 덧붙은 재질도 다음 조각이 이어 쓴다', () => {
  const share = samePaint(() => {}), first = tile(['Shop trims', trims(.9)]);
  share(first);
  const kept = first.children[0].material;
  kept.customProgramCacheKey = () => 'later';
  share(first);
  const second = tile(['Shop trims', trims(.9)]);
  share(second);
  assert.equal(second.children[0].material.uuid, kept.uuid);
});

test('뒤에 온 조각이 켜는 밤 불빛도 함께 쓰는 유리에 닿는다', () => {
  const share = samePaint(() => {}), glass = [interiorMaterial(), interiorMaterial()], tiles = glass.map(material => tile(['Shop glass', material]));
  tiles.forEach(share);
  const used = tiles[1].children[0].material, shader = { uniforms: {}, vertexShader: '#include <uv_vertex>', fragmentShader: '' };
  used.onBeforeCompile(shader);
  glass[1].userData.dusk.value = .6;
  assert.equal(tiles[0].children[0].material.uuid, used.uuid);
  assert.equal(shader.uniforms.dusk.value, .6);
});

test('간판처럼 그림이 다르거나 목록에 없는 재질은 바꾸지 않는다', () => {
  const share = samePaint(() => {}), make = () => tile(['Shop signs', new THREE.MeshStandardMaterial({ name: 'Shop signs' })], ['Shop trims', new THREE.MeshStandardMaterial({ name: 'Shop trims', map: new THREE.Texture() })]);
  const [a, b] = [make(), make()];
  share(a); share(b);
  for (const i of [0, 1]) assert.notEqual(a.children[i].material.uuid, b.children[i].material.uuid);
});
