// 정본: [종로·광화문 랜드마크](../../design/JONGNO-LANDMARKS-CANON.md)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { shotsIn } from './mapped/shots.js';
import { arrivalSubjects } from './world-real/director.js';
import { civicPlans, civicSubjects } from './world-real/civic.js';
import { buildings } from './world-real/jongno/buildings.js';
import { jongnoFigure, jongnoFixtureKind, jongnoKinds } from './world-real/jongno/landmarks.js';
import { Parts, partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, seoulBuildingSteps, civicLandmarks, pavedFloors, seoulPlans, seoulSubjects, standsIn } from './world-real/seoul-landmarks.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name];
  return [name, JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
})));

const tiles = ['-13_-2', '-13_-1', '-14_-2', '-12_-2', '-12_-1', '-14_-1', '-11_-3'];
const plans = tiles.flatMap(id => {
  const data = readTile(id), ground = groundSampler(data.elevation);
  return seoulPlans(data, ground).filter(({ kind }) => jongnoKinds.includes(kind)).map(plan => ({ plan, data, ground }));
});

test('every named building of 종로·광화문 stands once, in place of the records on its outline', () => {
  const named = plans.filter(({ plan }) => plan.kind !== jongnoFixtureKind);
  assert.deepEqual(named.map(({ plan }) => plan.name).toSorted(), Object.keys(buildings).toSorted());
  for (const { plan, data } of named) {
    const replaced = new Set(standsIn([plan], data.structures.buildings));
    for (const id of plan.removed) assert.ok(replaced.has(id), `${plan.name} ${id}`);
    const group = new THREE.Group();
    assembleSeoulBuildings(group, civicLandmarks([plan]), data.manifest, () => plan.floor, partsMaterial('test', undefined, [0, -1000, 0]));
    const box = new THREE.Box3().setFromBufferAttribute(group.children[0].geometry.getAttribute('position'));
    assert.ok(box.max.y - plan.floor > buildings[plan.name].height - 1 && box.max.y - plan.floor < buildings[plan.name].height + 8, `${plan.name} ${box.max.y - plan.floor}`);
    for (const value of group.children[0].geometry.getAttribute('position').array) assert.ok(Number.isFinite(value), plan.name);
  }
});

test('광화문광장 has its terrace, both 해치, the white palace wall, the fountain floor, the instruments and the turtle ship', () => {
  const things = plans.filter(({ plan }) => plan.kind === jongnoFixtureKind).map(({ plan }) => plan.thing).toSorted();
  assert.deepEqual(things, ['거북선', '과학기구', '광장', '광장', '궁장', '분수', '월대', '해치', '해치']);
  for (const subject of seoulSubjects(plans.map(({ plan }) => plan))) assert.ok(subject.away.length === 3 && subject.toRoad.every(Number.isFinite), subject.name);
});

test('the statues and the spring are built of shaped parts with no broken vertex', () => {
  for (const name of ['세종대왕상', '이순신장군상', '스프링']) {
    const parts = new Parts();
    jongnoFigure(name)(parts);
    const geometry = parts.build(), box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position'));
    assert.ok(geometry.getAttribute('position').array.every(Number.isFinite), name);
    assert.ok(box.max.y > { 세종대왕상: 10, 이순신장군상: 16.5, 스프링: 19 }[name], `${name} ${box.max.y}`);
  }
});

test('세종문화회관과 광화문광장은 주변 건물의 간판 대신 해당 건물과 광장을 촬영한다', () => {
  const data = readTile('-13_-2'), ground = groundSampler(data.elevation);
  const models = seoulPlans(data, ground), records = shotsIn(data.manifest);
  const fronts = civicPlans(data, ground, true, models);
  const subjects = [...civicSubjects(fronts), ...seoulSubjects(models)];
  for (const [title, expected] of [['세종문화회관', '종로건물'], ['광화문광장(광화문)', '종로시설']]) {
    const { point, kind } = records.find(row => row.name === title);
    assert.ok(!fronts.some(front => front.name === title));
    const [subject] = arrivalSubjects(subjects, point, records, { title, kind });
    assert.equal(subject?.kind, expected);
    if (expected === '종로시설') assert.ok(subject.wide <= 12);
  }
});

test('광화문 월대의 중앙 계단은 양옆 서수상 사이로 열린다', () => {
  const { plan } = plans.find(({ plan }) => plan.thing === '월대');
  const parts = new Parts();
  plan.draw(parts);
  const vertices = parts.build().getAttribute('position');
  const sides = new Set();
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    assert.ok(Number.isFinite(x + y + z));
    // Beyond the last tread, the two heads rise above the low plinths.
    if (z <= 48.7 / 2 + 1.68 || y < .4) continue;
    assert.ok(Math.abs(x) > 3.5 && Math.abs(x) < 4.5);
    sides.add(Math.sign(x));
  }
  assert.deepEqual(sides, new Set([-1, 1]));
});

test('포장 광장 두 곳과 분수, 월대에서 잔디를 제외한다', () => {
  const surfaces = plans.map(({ plan }) => plan).filter(plan => ['광장', '분수', '월대'].includes(plan.thing));
  assert.equal(surfaces.length, 4);
  for (const plan of surfaces) {
    const [{ ring }] = pavedFloors([plan]);
    const [x, z] = plan.point;
    assert.deepEqual(ring[0], ring.at(-1));
    if (plan.ring) assert.deepEqual(ring, plan.ring.map(([u, v]) => [x + u, z + v]));
    else {
      assert.ok(Math.abs(Math.hypot(ring[0][0] - x, ring[0][1] - z) - Math.hypot(14.85, 24.35)) < 1e-6);
    }
  }
});

test('서울도서관 미션은 시청 모형의 옛 청사 시계탑 앞에서 찍는다', () => {
  const data = readTile('-13_-1'), ground = groundSampler(data.elevation);
  const models = seoulPlans(data, ground), records = shotsIn(data.manifest);
  const fronts = civicPlans(data, ground, true, models);
  const title = '서울도서관';
  assert.ok(!fronts.some(plan => plan.name === title));
  const { point, kind } = records.find(row => row.name === title);
  const [subject] = arrivalSubjects(seoulSubjects(models), point, records, { title, kind });
  assert.equal(subject.name, title);
  assert.ok(subject.toRoad[1] > .95);
  assert.ok(subject.shown.some(([, , y]) => y === 30));
  assert.ok(Math.hypot(subject.point[0] - point[0], subject.point[1] - point[1]) < 20);
});

test('종로 건물의 정점·마감·삼각형은 한 조각씩 모아 그려도 일반 부품과 일치한다', () => {
  const batch = plans.filter(({ plan, data }) => data.manifest.id === '-13_-2' && buildings[plan.name]);
  assert.ok(batch.length > 1);
  const original = new Parts(), group = new THREE.Group();
  for (const { plan, ground } of batch) {
    const spec = buildings[plan.name];
    spec.draw(original, { rings: plan.rings, floor: plan.floor, top: plan.floor + spec.height, ground, spec });
  }
  const reference = original.build(), { data, ground } = batch[0];
  const steps = seoulBuildingSteps(group, batch.map(({ plan }) => plan), data.manifest, ground, new THREE.MeshBasicMaterial());
  assert.equal([...steps].length, batch.length);
  assert.equal(group.children.length, 1);
  const result = group.children[0].geometry;
  assert.ok(result.attributes.position.count > 65535);
  for (const name of ['position', 'normal', 'color', 'finish']) {
    assert.ok(result.attributes[name].array.length === reference.attributes[name].array.length);
    assert.ok(result.attributes[name].array.every((v, i) => Object.is(v, reference.attributes[name].array[i])), name);
  }
  assert.equal(result.index.array.constructor, reference.index.array.constructor);
  assert.equal(result.index.count, reference.index.count);
  assert.ok(result.index.array.every((v, i) => v === reference.index.array[i]));
  group.children[0].material.dispose();
  result.dispose();
  reference.dispose();
});

test('대학로예술극장 도착 시 별도 간판을 만들지 않고 공연장 모형을 촬영한다', () => {
  const title = '대학로예술극장';
  const { data, ground } = plans.find(({ plan }) => plan.name === title);
  const models = seoulPlans(data, ground), records = shotsIn(data.manifest);
  const fronts = civicPlans(data, ground, true, models);
  assert.ok(!fronts.some(front => front.name === title));
  const { point, kind } = records.find(row => row.name === title);
  const [subject] = arrivalSubjects([...civicSubjects(fronts), ...seoulSubjects(models)], point, records, { title, kind });
  assert.equal(subject?.name, title);
  assert.equal(subject.kind, '종로건물');
  assert.equal(subject.target[2], 14);
  assert.ok(subject.away.every(distance => distance >= 55 && distance <= 75));
});
