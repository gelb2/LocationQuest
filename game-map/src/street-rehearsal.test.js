import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { rehearseBlock } from './world-real/block-rehearsal.js';
import { stopShapes } from './world-real/bus-stops.js';
import { ownership } from './world-real/geometry.js';
import { paintKey } from './world-real/same-paint.js';
import { groundIn } from './world-real/shell-geometry.js';
import { drain } from './world-real/steps.js';
import { namsanTowerSteps } from './world-real/street-buildings/namsan-tower.js';
import { assembleFixtures } from './world-real/street-fixtures.js';
import { rehearseBridge, rehearseLandmarks, rehearseShadows, rehearseSites, rehearseStreet, rehearseWaterside } from './world-real/street-rehearsal.js';
import { rehearseGround } from './world-real/tile-warm.js';

const context = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : /^create.*Gradient$/.test(String(key)) ? () => ({ addColorStop() {} }) : key === 'createImageData' || key === 'getImageData' ? (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) : () => {}, set: () => true });

test('하강 뒤에 짓는 거리 소품의 재질을 로딩에서 모두 한 번 그릴 수 있다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
  const detail = new THREE.Texture(), street = rehearseStreet(detail, stopShapes, { kept: true });
  const drawn = [];
  street.group.traverse(object => { if (object.isMesh || object.isLine) drawn.push(object); });
  const names = new Set(drawn.map(({ material }) => material.name || material.type));
  for (const name of ['Bus stops', 'Shelter glass', 'Bus stop names', 'Wall letters', 'Street boxes', 'Street signs', 'Utility poles', 'Street wires', 'Impostor wire']) assert.ok(names.has(name), name);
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
  const paint = name => Object.assign(new THREE.MeshStandardMaterial(), { name }), mats = { bridge: paint('bridge'), stone: paint('stone'), darkMetal: paint('darkMetal'), fallenMetal: paint('fallenMetal'), deck: paint('deck'), span: paint('span'), footway: paint('footway') };
  let gone = 0;
  for (const material of Object.values(mats)) material.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseBridge(mats), drawn = [];
  group.traverse(object => { if (object.isMesh) drawn.push(object); });
  const has = (material, instanced) => drawn.some(mesh => mesh.material === material && Boolean(mesh.isInstancedMesh) === instanced && mesh.castShadow && mesh.receiveShadow);
  assert.ok(has(mats.darkMetal, true), '난간');
  assert.ok(has(mats.fallenMetal, false), '떨어진 난간 조각');
  assert.ok(has(mats.stone, true), '징검돌');
  assert.ok(has(mats.span, false), '상판의 옆면');
  assert.ok(has(mats.deck, false), '차도');
  assert.ok(drawn.some(({ material, geometry }) => material.isMeshBasicMaterial && material.transparent && geometry.attributes.color.itemSize === 4), '접촉 음영');
  assert.equal(group.visible, false);
  dispose();
  assert.equal(gone, 0, '조각이 함께 쓰는 재질은 지우지 않는다');
});

test('출발지에 물이나 먼 칸이 없어도 땅의 재질을 모두 로딩에서 한 번 그릴 수 있다', () => {
  const lands = Object.fromEntries(['terrain', 'terrainSolid', 'terrainPlain', 'terrainSolidPlain'].map(name => [name, new THREE.MeshStandardMaterial({ name })])), all = Object.values(lands), gone = [];
  for (const material of all) material.addEventListener('dispose', () => gone.push('재질'));
  const wetBank = new THREE.MeshStandardMaterial({ name: 'wetBank' }), { group, dispose } = rehearseGround({ ...lands, wetBank });
  assert.deepEqual([group.visible, group.children.map(({ material }) => material)], [false, [...all, wetBank]]);
  // 원에 걸치는 것은 먼 칸의 땅과 물가의 흙이다. 버리는 줄을 더한 재질도 로딩에서 엮는다.
  assert.deepEqual(group.children.filter(({ userData }) => userData.ringed).map(({ material }) => material), [lands.terrainPlain, lands.terrainSolidPlain, wetBank]);
  const bank = group.children.pop();
  assert.deepEqual([bank.receiveShadow, bank.castShadow, Object.keys(bank.geometry.attributes).sort()], [true, false, ['bankMoisture', 'color', 'normal', 'position', 'uv']]);
  // 셰이더의 종류는 그림자와 속성으로도 갈린다. 조각의 땅과 같아야 엮어 둔 것을 쓴다.
  const { index } = new THREE.PlaneGeometry(), arrays = { position: new Float32Array(12), normal: new Float32Array(12), uv: new Float32Array(8), color: new Float32Array(12), index: index.array };
  const tile = groundIn({ ground: lands }, arrays, { count: 0 });
  const looks = ({ geometry, receiveShadow, castShadow }) => [receiveShadow, castShadow, Object.entries(geometry.attributes).map(([name, { itemSize, array, normalized }]) => [name, itemSize, array.constructor, normalized])];
  for (const mesh of group.children) assert.deepEqual(looks(mesh), looks(tile));
  group.children[0].geometry.addEventListener('dispose', () => gone.push('도형'));
  dispose();
  assert.deepEqual(gone, ['도형'], '조각이 돌려 쓰는 재질은 지우지 않는다');
});

test('출발지에 공사장과 터널이 없어도 맨흙, 잔해, 터널 입구를 로딩에서 한 번 그릴 수 있다', () => {
  const land = new THREE.MeshStandardMaterial({ name: 'Bare earth', vertexColors: true });
  let gone = 0;
  land.addEventListener('dispose', () => gone++);
  const concrete = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  concrete.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseSites({ land, concrete, detail: new THREE.Texture() }), names = [...new Set(group.children.map(({ name }) => name))];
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

test('남산 조각이 서기 전에도 N서울타워의 셰이더를 로딩에서 한 번 그릴 수 있다', () => {
  const detail = new THREE.Texture(), { group, dispose } = rehearseLandmarks(detail), [stand] = group.children, tile = new THREE.Group();
  drain(namsanTowerSteps(tile, { x: 0, z: 0, base: 0 }, () => 0, detail));
  const tower = tile.getObjectByName('N Seoul Tower');
  assert.deepEqual(Object.keys(stand.geometry.attributes).sort(), Object.keys(tower.geometry.attributes).sort());
  assert.deepEqual([stand.castShadow, stand.receiveShadow], [tower.castShadow, tower.receiveShadow], '그림자를 주고받는 것도 같아야 같은 셰이더를 쓴다');
  assert.equal(paintKey(stand.material), paintKey(tower.material));
  const source = material => { const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; material.onBeforeCompile(shader); return shader.vertexShader + shader.fragmentShader; };
  assert.equal(source(stand.material), source(tower.material));
  assert.equal(stand.geometry.userData.whole, true, '전차를 가릴 때 옅어지는 처리가 붙는다');
  assert.equal(group.visible, false);
  dispose();
});

test('그리는 차례가 바뀌어도 새로 나오지 않게 그림자용 셰이더의 모든 조합을 로딩에서 그린다', () => {
  const { group, dispose } = rehearseShadows();
  // three.js가 그림자용 재질에 옮겨 적는 값이다. 오려 내는 재질만 제 사본을 쓴다.
  const way = mesh => [Boolean(mesh.isInstancedMesh), Boolean(mesh.instanceColor), mesh.material.shadowSide, Boolean(mesh.material.map)].join();
  const ways = new Set(group.children.map(way));
  for (const kind of ['false,false', 'true,false', 'true,true']) for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) for (const picture of [false, true]) assert.ok(ways.has([kind, side, picture].join()), [kind, side, picture].join());
  assert.equal(group.children.length, ways.size, '같은 조합을 두 번 그리지 않는다');
  for (const { castShadow, material, geometry } of group.children) {
    assert.ok(castShadow && material.isMeshDepthMaterial && !material.alphaTest && !material.alphaMap && !material.alphaToCoverage);
    assert.deepEqual(Object.keys(geometry.attributes).sort(), ['normal', 'position', 'uv']);
  }
  assert.equal(group.visible, false);
  let gone = 0;
  for (const material of new Set(group.children.map(({ material }) => material))) material.addEventListener('dispose', () => gone++);
  dispose();
  assert.equal(gone, 6);
});

test('출발지 둘레에서 막이 걷힌 뒤에 붙는 거리 물체도 로딩에서 모두 한 번 그릴 수 있다', t => {
  const before = globalThis.document, own = ownership.id;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  ownership.on = true;
  ownership.id = 'the tile being built';
  t.after(() => { globalThis.document = before; ownership.on = false; ownership.id = own; });
  const paint = name => new THREE.MeshStandardMaterial({ name, map: new THREE.Texture() });
  const mats = { finishes: undefined, detail: new THREE.Texture(), ...Object.fromEntries(['laneWhite', 'laneYellow', 'gardenWall', 'bridge', 'roof', 'roofTile'].map(name => [name, paint(name)])), facades: Array.from({ length: 12 }, (_, index) => paint('facade ' + index)) };
  let gone = 0;
  for (const material of [mats.detail, ...Object.values(mats).flat().filter(Boolean)]) for (const each of [material, material.map]) each?.addEventListener('dispose', () => gone++);
  const { group, dispose } = rehearseBlock(mats, { kept: true, packed: true }), drawn = [];
  group.traverse(object => { if (object.isMesh || object.isPoints) drawn.push(object); });
  const names = new Set(drawn.flatMap(({ name, material }) => [name, material.name]));
  for (const name of ['Street walls', 'Street lamps', 'Lamp pools', 'Lamp halos', 'Close grass', 'Car paint', 'Building trims', 'Shop trims', 'Shop glass', 'Greenhouses', 'Seoul civic buildings']) assert.ok(names.has(name), name);
  assert.ok(drawn.some(({ material }) => mats.facades.includes(material)), '외벽 설정이 없는 건물의 벽');
  // 가로등, 신호등, 울타리는 한 재질과 한 셰이더를 쓴다. 그 가운데 하나만 그려도 모두 엮인다.
  const dither = ({ material }) => material.customProgramCacheKey().includes('instance-dither');
  assert.equal(drawn.filter(({ name }) => ['Street lamps', 'Signal light', 'Guard fences'].includes(name)).length, 1);
  assert.ok(drawn.some(mesh => mesh.material.name === 'Seoul civic buildings' && !mesh.isInstancedMesh && dither(mesh)), '낱개로 선 명소');
  assert.ok(drawn.every(({ geometry }) => !geometry.userData.owners), '가림 번호를 남기지 않는다');
  assert.ok(drawn.every(({ name }) => !/signs/.test(name)), '간판은 따로 준비한다');
  assert.equal(ownership.id, 'the tile being built', '짓던 조각의 주인을 되돌린다');
  assert.equal(group.visible, false, '화면에 보이지 않는다');
  dispose();
  assert.equal(gone, 0, '조각이 함께 쓰는 재질과 그림은 지우지 않는다');
});
