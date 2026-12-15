// 정본: 남산 정상 부위별 정본 · 남산 서쪽 기념관과 성벽 전시관
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parkingBays } from './mapped/parking.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { seoulPlans, standsIn, seoulSubjects } from './world-real/seoul-landmarks.js';
import { namsanBuildings } from './world-real/namsan-buildings.js';
import { Parts } from './world-real/parts.js';
import * as THREE from 'three';
import { prepareNamsanBuildings } from './world-real/buildings.js';
import { civicPlans } from './world-real/civic.js';
import { hanokPlans, villagePlan } from './world-real/hanok.js';
import { arrivalSubjects } from './world-real/director.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
function read(id) {
  const tile = tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    return [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz', root))))];
  })));
  const ground = tileGrounds(tile).terrainAt;
  const before = seoulPlans(tile, ground);
  tile.manifest.namsanTower = [198958.1 - index.grid.west - tile.manifest.anchor[0], index.grid.north - 550191.7 - tile.manifest.anchor[1]];
  prepareNamsanBuildings(tile);
  return { tile, ground, before, plans: seoulPlans(tile, ground) };
}
const north = read('-13_0'), south = read('-13_1');
const { tile } = north;
const house = read('-12_-1');
const areas = [north, south, house];
const exhibits = areas.flatMap(area => area.plans.filter(p => p.exhibit));

test('남산 전시·공연 시설 다섯 곳은 촬영 좌표를 유지하고 공용 현관 없이 한 동씩 대체한다', () => {
  const kinds = new Map([['한양도성 유적전시관', '명소'], ['안중근의사기념관', '박물관'],
    ['초전섬유 퀼트박물관', '박물관'], ['소슬금 갤러리', '미술관'], ['한국의집 민속극장', '명소']]);
  assert.deepEqual(exhibits.map(p => p.name).sort(), [...kinds.keys()].sort());
  for (const { tile, ground, before, plans } of areas) {
    assert.ok(!before.some(p => p.exhibit));
    const fronts = civicPlans(tile, ground, true, plans, hanokPlans(tile, ground), villagePlan(tile));
    for (const p of plans.filter(p => p.exhibit)) {
      assert.equal(standsIn([p], tile.structures.buildings).length, 1);
      assert.ok(!fronts.some(f => f.name === p.name));
      const focus = { title: p.name, kind: kinds.get(p.name) };
      const [subject] = arrivalSubjects(seoulSubjects(plans), p.origin, [], focus);
      assert.deepEqual(subject.point, p.point);
    }
  }
});

test('유적전시관 인근 필지에서 층수가 기록된 한 동만 19층을 유지한다', () => {
  for (const key of ['16273', '06150', '06853', '07197', '18764']) {
    const item = tile.structures.buildings.find(b => b.sourceId === 'gis_buildings/11140000' + key + '0');
    assert.equal(item.floors, key === '16273' ? 19 : 1);
    if (key !== '16273') assert.equal(item.heightQuality, 'display_estimate');
  }
});

function probe(name) {
  const p = exhibits.find(item => item.name === name);
  const parts = new Parts();
  namsanBuildings[name].draw(parts, p.shells, areas.find(area => area.plans.includes(p)).ground);
  assert.ok(parts.position.length && parts.position.every(Number.isFinite));
  const mesh = new THREE.Mesh(parts.build(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const [x, z] = p.point, [u, v] = p.axis;
  return (a, b, h, direction = [-u, 0, -v]) => {
    const start = new THREE.Vector3(x + v * a + u * b, p.floor + h, z - u * a + v * b);
    return new THREE.Raycaster(start, new THREE.Vector3(...direction)).intersectObject(mesh)[0]?.distance ?? Infinity;
  };
}

test('기념관은 가로 네 칸 세로 세 칸 모두 지붕이 있다', () => {
  const distance = probe('안중근의사기념관');
  for (const x of [-15, -5, 5, 15]) for (const z of [-10, 0, 10]) {
    const height = 16 - distance(x, z, 16, [0, -1, 0]);
    assert.ok(Math.abs(height - 10.4) < .1, String(height));
  }
});

test('성벽 보호각은 관람로 위를 덮고 앞면은 열려 있다', () => {
  const distance = probe('한양도성 유적전시관');
  const [u, v] = exhibits.find(p => p.name === '한양도성 유적전시관').axis;
  assert.ok(distance(0, 5, 4, [0, 1, 0]) < 4.1);
  assert.ok(distance(0, 5, 4, [0, -1, 0]) < 4.1);
  assert.ok(distance(0, 13, 4, [-u, 0, -v]) > 8);
});

test('퀼트박물관 아치가 출입문보다 1m 이상 돌출된다', () => {
  const distance = probe('초전섬유 퀼트박물관');
  const arch = distance(5.47, 25, 2.7), door = distance(5.47, 25, -1);
  assert.ok(arch > 4.5 && arch < 4.8 && door < 6 && door - arch > 1, [arch, door].join());
});

test('소슬금 갤러리 전시실은 유리문 안쪽까지 열린다', () => {
  const distance = probe('소슬금 갤러리');
  const glass = distance(-1.52, 6, 3.2), wall = distance(0, 6, 3.2);
  assert.ok(glass < 2.5 && wall > 4 && wall < 5, [glass, wall].join());
});

test('한국의집은 중정을 비우고 극장 처마와 4층 취선관을 서로 다른 높이로 짓는다', () => {
  const distance = probe('한국의집 민속극장');
  const height = (x, z) => 40 - distance(x, z, 40, [0, -1, 0]);
  assert.ok(height(12, 9) < 0);
  assert.ok(height(-10, 31.8) > 3.3 && height(-10, 31.8) < 6.5);
  assert.ok(Math.abs(height(29, 20) - 17.4) < .1);
  const p = exhibits.find(p => p.name === '한국의집 민속극장');
  const parts = new Parts();
  namsanBuildings[p.name].draw(parts, p.shells, house.ground);
  const mesh = parts.build();
  mesh.computeBoundingBox();
  assert.ok(mesh.boundingBox.max.y < p.floor + 17.5);
  mesh.dispose();
});

test('한국의집 전정의 자동 주차선만 제거하고 인접 주차장은 유지한다', () => {
  const data = house.tile;
  const bays = (id, active) => parkingBays({ ...data, manifest: active ? data.manifest : {},
    street: { ...data.street, parkingLots: data.street.parkingLots.filter(lot => lot.id === 'street_objects/osm-parking/' + id + ':0') } }, 5);
  assert.ok(bays(766905411, false).length > 0);
  assert.deepEqual(bays(766905411, true), []);
  const adjacent = bays(766905410, false);
  assert.ok(adjacent.length > 0);
  assert.deepEqual(bays(766905410, true), adjacent);
});
