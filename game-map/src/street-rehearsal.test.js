import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { stopShapes } from './world-real/bus-stops.js';
import { assembleFixtures } from './world-real/street-fixtures.js';
import { rehearseMarks, rehearseBlock, rehearseBridge, rehearseSites, rehearseStreet, rehearseWaterside } from './world-real/street-rehearsal.js';

const context = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : key === 'getImageData' ? (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) : key === 'createImageData' ? (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) : () => {}, set: () => true });

test('하강 뒤에 짓는 거리 소품의 재질을 로딩에서 모두 한 번 그릴 수 있다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
  const detail = new THREE.Texture(), street = rehearseStreet(detail, stopShapes, { kept: true });
  const drawn = [];
  street.group.traverse(object => { if (object.isMesh || object.isLine) drawn.push(object); });
  const names = new Set(drawn.map(({ material }) => material.name || material.type));
  for (const name of ['Bus stops', 'Shelter glass', 'Bus stop names', 'Wall letters', 'Street boxes', 'Street signs', 'Utility poles', 'LineBasicMaterial']) assert.ok(names.has(name), name);
  assert.ok(drawn.every(({ geometry }) => geometry.attributes.position?.count > 0), '빈 도형으로 준비하지 않는다');
  assert.ok(drawn.filter(({ material }) => material.name === 'Bus stop names').some(({ isInstancedMesh }) => !isInstancedMesh));
  assert.equal(street.group.visible, false, '화면에 보이지 않는다');
  const sign = root => root.getObjectByProperty('name', 'Street signs').material.map, tile = new THREE.Group();
  assembleFixtures(tile, { street: { signals: [{ id: 'sign', point: [0, 0], toRoad: [0, 1], role: 'traffic_sign' }] }, structures: { buildings: [] } }, () => 0, () => false);
  assert.notEqual(sign(tile), sign(street.group), '조각을 놓아도 준비용 텍스처는 남는다');
  assert.equal(sign(tile).source, sign(street.group).source, '표지판 그림은 한 번만 올린다');
  assert.ok(sign(tile).onUpdate && sign(tile).version > 0);
  street.dispose();
});

test('출발지에 다리가 없어도 다리의 난간·받침·접촉 음영을 로딩에서 한 번 그릴 수 있다', () => {
  const paint = name => Object.assign(new THREE.MeshStandardMaterial(), { name }), mats = { bridge: paint('bridge'), darkMetal: paint('darkMetal'), deck: paint('deck'), kerb: paint('kerb') };
  let gone = 0;
  for (const material of Object.values(mats)) material.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseBridge(mats), drawn = [];
  group.traverse(object => { if (object.isMesh) drawn.push(object); });
  const has = (material, instanced) => drawn.some(mesh => mesh.material === material && Boolean(mesh.isInstancedMesh) === instanced && mesh.castShadow && mesh.receiveShadow);
  assert.ok(has(mats.darkMetal, true), '난간');
  assert.ok(has(mats.darkMetal, false), '떨어진 난간 조각');
  assert.ok(has(mats.bridge, true), '턱과 받침');
  assert.ok(has(mats.bridge, false), '상판의 옆면');
  assert.ok(has(mats.deck, false), '차도');
  assert.ok(drawn.some(({ material, geometry }) => material.isMeshBasicMaterial && material.transparent && geometry.attributes.color.itemSize === 4), '접촉 음영');
  assert.equal(group.visible, false);
  dispose();
  assert.equal(gone, 0, '조각이 함께 쓰는 재질은 지우지 않는다');
});

test('출발지에 공사장과 터널이 없어도 맨흙, 잔해, 터널 입구를 로딩에서 한 번 그릴 수 있다', () => {
  const land = new THREE.MeshStandardMaterial({ name: 'Bare earth', vertexColors: true });
  let gone = 0;
  land.addEventListener('dispose', () => gone++);
  const concrete = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  concrete.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseSites({ land, concrete, detail: new THREE.Texture() }), names = group.children.map(({ name }) => name);
  assert.deepEqual(names.sort(), ['Site debris', 'Site earth', 'Site works', 'Street records', 'Tunnel earth', 'Tunnel panels', 'Tunnel steel']);
  assert.ok(group.children.every(({ name, castShadow, receiveShadow, geometry }) => (name === 'Tunnel panels' || castShadow && receiveShadow) && geometry.attributes.position.count > 0));
  assert.equal(group.visible, false);
  dispose();
  assert.equal(gone, 0);
});

test('출발지에 강과 선로가 없어도 물, 거품, 반짝임, 강가 돌, 선로를 로딩에서 한 번 그릴 수 있다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
  const mirror = { texture: new THREE.Texture(), matrixFor() {} }, detail = new THREE.Texture();
  const { group, dispose } = rehearseWaterside({ mirror, riverbed: new THREE.Texture(), detail, kept: true, packed: true }), drawn = [];
  group.traverse(object => { if (object.isMesh || object.isLine || object.isPoints) drawn.push(object); });
  const water = drawn.filter(({ material }) => material.name === 'GyeonganSurveyWater');
  assert.equal(new Set(water.map(({ material }) => material.fragmentShader)).size, 2, '거울을 읽는 강과 읽지 않는 시내');
  assert.ok(drawn.some(({ geometry }) => geometry.attributes.isMetal), '반짝임');
  assert.ok(drawn.some(({ material }) => material.uniforms?.elapsed), '거품');
  const names = new Set(drawn.map(({ name }) => name));
  for (const name of ['Rail bed', 'Rails', 'Sleepers', 'Rail works', 'Rail wires', 'Bank stones']) assert.ok(names.has(name), name);
  assert.ok(drawn.every(({ geometry }) => geometry.attributes.position.count > 0), '빈 도형으로 준비하지 않는다');
  assert.equal(group.visible, false);
  dispose();
});

test('출발지에 차, 가게, 가로등, 담장, 풀이 없어도 로딩에서 한 번 그릴 수 있다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
  const picture = () => new THREE.Texture(), garden = { map: picture(), normalMap: picture(), roughnessMap: picture(), roughness: .9, color: new THREE.Color('#aaa') };
  let gone = 0;
  garden.map.addEventListener('dispose', () => gone++);
  const paint = name => Object.assign(new THREE.MeshStandardMaterial(), { name }), mats = { gardenWall: garden, bridge: paint('bridge'), laneWhite: paint('laneWhite'), laneYellow: paint('laneYellow') };
  for (const mat of [mats.bridge, mats.laneWhite, mats.laneYellow]) mat.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseBlock({ mats, kept: true, packed: true }), drawn = [];
  group.traverse(object => { if (object.isMesh || object.isPoints) drawn.push(object); });
  const names = new Set(drawn.map(({ name, material }) => name || material.name));
  for (const name of ['Moving cars', 'Street walls', 'Close grass', 'Building trims', 'Car paint', 'Street posts', 'Street lamps', 'Signal light', 'Guard fences', 'Shop trims', 'Shop glass', 'Lamp pools', 'Lamp halos']) assert.ok(names.has(name), name + ' / ' + [...names]);
  const flat = drawn.filter(({ name, material }) => material.isMeshBasicMaterial && name !== 'Lamp pools').map(({ material }) => [material.transparent, material.fog, Boolean(material.alphaMap)].join());
  assert.deepEqual(new Set(flat), new Set(['true,true,true', 'false,true,false', 'true,false,false']), '차 밑의 그늘, 등불, 앞길의 빛');
  assert.ok(drawn.every(({ geometry }) => geometry.attributes.position.count > 0), '빈 도형으로 준비하지 않는다');
  assert.equal(group.visible, false);
  dispose();
  assert.equal(gone, 0, '조각이 나눠 쓰는 재질과 담장 그림은 지우지 않는다');
});

test('길과 표지는 비어 있을 때도 그릴 때와 같은 도형의 값을 갖는다', () => {
  const { group, dispose } = rehearseMarks(), drawn = [];
  group.traverse(object => { if (object.isMesh) drawn.push(object); });
  assert.equal(drawn.length, 4);
  for (const { geometry } of drawn) assert.ok(geometry.attributes.position.count > 0);
  assert.equal(drawn.filter(({ geometry }) => geometry.attributes.color).length, 2);
  dispose();
  assert.equal(group.children.length, 0);
});
