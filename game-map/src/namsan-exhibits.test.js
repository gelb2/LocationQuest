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
import { namsanTowerFrom, prepareNamsanBuildings } from './world-real/buildings.js';
import { towerSite } from './world-real/street-buildings/namsan-tower.js';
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
  tile.manifest.namsanTower = namsanTowerFrom(tile.manifest, index.grid, towerSite);
  prepareNamsanBuildings(tile);
  return { tile, ground, before, plans: seoulPlans(tile, ground) };
}
const north = read('-13_0'), south = read('-13_1');
const { tile } = north;
const house = read('-12_-1');
const areas = [north, south, house];
const exhibits = areas.flatMap(area => area.plans.filter(p => p.exhibit));
// 장소 목록에 없어 landmarks/namsan.json으로 서는 두 전시관도 같은 모형 검사를 받는다.
const models = [...exhibits, ...areas.flatMap(area => area.plans.filter(p => ['한양도성 유적전시관', '소슬금 갤러리'].includes(p.name)))];

test('남산 전시·공연 시설 세 곳은 촬영 좌표를 유지하고 공용 현관 없이 한 동씩 대체한다', () => {
  const kinds = new Map([['안중근의사기념관', '박물관'], ['초전섬유 퀼트박물관', '박물관'], ['한국의집 민속극장', '명소']]);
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

test('장소 목록에서 빠진 두 전시관은 모형 한 동씩이 서고 공용 현관이 없다', () => {
  assert.deepEqual(models.slice(exhibits.length).map(p => p.name).sort(), ['소슬금 갤러리', '한양도성 유적전시관']);
  for (const { tile, ground, plans } of [north, south]) {
    const fronts = civicPlans(tile, ground, true, plans, hanokPlans(tile, ground), villagePlan(tile));
    for (const p of plans.filter(p => models.slice(exhibits.length).includes(p))) {
      assert.equal(standsIn([p], tile.structures.buildings).length, 1);
      assert.ok(!fronts.some(f => f.name === p.name));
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
  const p = models.find(item => item.name === name);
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
  const [u, v] = models.find(p => p.name === '한양도성 유적전시관').axis;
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

test('후암교회는 국토지리정보원 본체와 진입부를 따라 필지 도형 세 개를 한 번만 대체한다', () => {
  const { plans, before, ground, tile } = south;
  assert.ok(!before.some(p => p.name === '후암교회'));
  const [church] = plans.filter(p => p.name === '후암교회');
  const spec = namsanBuildings.후암교회;
  assert.deepEqual(standsIn([church], tile.structures.buildings), spec.sources.map(id => id + ':0'));
  const reversed = { ...tile, structures: { buildings: [...tile.structures.buildings].reverse() } };
  assert.deepEqual(seoulPlans(reversed, ground).find(p => p.name === church.name), church);
  const parts = new Parts();
  spec.draw(parts, church.shells, ground, null, spec);
  assert.ok(parts.position.every(Number.isFinite));
  const points = [];
  for (let i = 0; i < parts.position.length; i += 3) points.push(parts.position.slice(i, i + 3));
  const [hall, wing, entry] = church.shells;
  assert.equal(hall.heightM, 27.16);
  assert.ok(Math.abs(Math.max(...points.map(p => p[1])) - hall.baseY - 27.16) < .001);
  assert.equal(wing.heightM + wing.baseY, hall.baseY + 14);
  assert.equal(entry.heightM + entry.baseY, hall.baseY + 5.9);
  // EPSG:5186 vertices of B0010000000R7HFCI and B0010000000R7HFEK, relative to tile -13_1.
  for (const [x, z] of [[-232.49, -221.36], [-264.9, -247.18], [-249.29, -250.11], [-276.58, -227.5], [-229.12, -217.82]]) {
    assert.ok(points.some(([u,,v]) => Math.hypot(u - x, v - z) < 1), [x, z].join(','));
  }
  // NGII B0010000 projected from EPSG:5179 into the tile. Rasterise the union, including both low returns.
  const survey = [
    [ // B0010000000R7HFCI
      [-233.24, -225.46], [-232.49, -221.36], [-242.26, -219.54], [-250.25, -218.05], [-252.36, -217.66],
      [-250.57, -208.24], [-250.46, -207.64], [-257.57, -206.42], [-260.39, -209.08], [-260.45, -209.73],
      [-261.23, -209.63], [-263.26, -212.07], [-263.55, -212.3], [-264.05, -212.23], [-266.41, -214.33],
      [-266.93, -217.28], [-268.31, -217.03], [-268.72, -218.93], [-270.64, -218.58], [-270.94, -220.14],
      [-271.93, -220.01], [-275.96, -223.97], [-276.58, -227.5], [-275.34, -227.75], [-275.5, -228.83],
      [-268.91, -232.78], [-263.02, -234.34], [-264.9, -247.18], [-249.29, -250.11], [-246.91, -237.24],
      [-239.56, -238.62], [-239.06, -236.09], [-235.29, -236.74],
    ],
    [ // B0010000000R7HFEK
      [-229.91, -221.8], [-229.12, -217.82], [-241.41, -215.58], [-242.19, -219.43],
    ],
    [ // B0010000000R7HFGM
      [-250.0, -216.78], [-249.99, -208.31], [-250.57, -208.24], [-252.36, -217.66], [-250.25, -218.05],
    ],
    [ // B0010000000R7HFHN
      [-250.0, -216.78], [-250.25, -218.05], [-242.26, -219.54], [-241.96, -218.28],
    ],
  ];
  const expected = new Set(), actual = new Set();
  for (const ring of survey) {
    const poly = ring.map(([x, z]) => new THREE.Vector2(x, z));
    for (const face of THREE.ShapeUtils.triangulateShape(poly, [])) cover(expected, ...face.map(i => poly[i]));
  }
  const flat = points.map(([x,,z]) => new THREE.Vector2(x, z));
  for (let i = 0; i < parts.index.length; i += 3) cover(actual, ...parts.index.slice(i, i + 3).map(k => flat[k]));
  const shared = [...expected].filter(id => actual.has(id)).length;
  assert.ok(shared / (expected.size + actual.size - shared) >= .95, '후암교회 수치지도와 외곽 불일치');
});

// Sample at the centres of 25 cm cells. A vertical wall has no projected area.
function cover(cells, a, b, c) {
  const triangle = new THREE.Triangle(...[a, b, c].map(p => new THREE.Vector3(p.x, p.y, 0)));
  if (triangle.getArea() < 1e-7) return;
  const p = new THREE.Vector3();
  for (let i = Math.floor(4 * Math.min(a.x, b.x, c.x)); i < 4 * Math.max(a.x, b.x, c.x); i++) {
    for (let j = Math.floor(4 * Math.min(a.y, b.y, c.y)); j < 4 * Math.max(a.y, b.y, c.y); j++) {
      if (triangle.containsPoint(p.set((i + .5) / 4, (j + .5) / 4, 0))) cells.add(i + ',' + j);
    }
  }
}

test('회현체육센터 21274는 브이월드 1층·7.7m를 따르고 북쪽 창은 간판 앞을 가리지 않는다', () => {
  const name = '회현체육센터';
  const { plans, ground, before, tile } = north;
  assert.ok(!before.some(p => p.name === name));
  const plan = plans.find(p => p.name === name);
  const main = tile.structures.buildings.find(b => b.sourceId === 'gis_buildings/11140000212740');
  const annex = tile.structures.buildings.find(b => b.sourceId === 'gis_buildings/11140000212730');
  assert.deepEqual([main.floors, main.heightM, annex.floors, annex.heightM], [1, 7.7, 1, 7.7]);
  assert.deepEqual(standsIn([plan], tile.structures.buildings), [main.id]);
  const parts = new Parts(), spec = namsanBuildings[name];
  spec.draw(parts, plan.shells, ground);
  assert.ok(parts.position.every(Number.isFinite));
  const geometry = parts.build();
  geometry.computeBoundingBox();
  assert.ok(Math.abs(geometry.boundingBox.max.y - plan.floor - 7.7) < .001);
  const [u, v] = plan.axis, [x, z] = plan.point;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const direction = new THREE.Vector3(-u, 0, -v);
  const front = (a, h) => {
    const eye = new THREE.Vector3(x + 40 * u + a * v, plan.floor + h, z + 40 * v - a * u);
    return 40 - new THREE.Raycaster(eye, direction).intersectObject(mesh)[0].distance;
  };
  const { at, size, text } = spec.plaque;
  assert.equal(text, '중구회현체육센터');
  assert.equal(plan.shells[0].ring.length, 40);
  assert.ok(front(-5.16, 1.4) > 15);
  assert.ok(front(-6, 2.96) > 17);
  for (let i = -4; i <= 4; i++) {
    const gap = at[2] - front(at[0] + size[0] * i / 10, at[1]);
    assert.ok(gap > 0 && gap < .1, '간판과 벽 간격 ' + gap);
  }
  assert.ok(front(5, 4) < 15.3);
  assert.ok(front(5, 7) < 13);
});

test('해오름극장의 기둥 사이에서 유리벽과 일곱 쌍의 문이 보인다', () => {
  const { plans, ground } = read('-11_0');
  const plan = plans.find(p => p.name === '국립극장');
  const spec = namsanBuildings.국립극장, parts = new Parts();
  spec.draw(parts, plan.shells, ground);
  const geometry = parts.build(), material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  const [u, v] = spec.axis, { point: [x, z], baseY } = plan.shells[0];
  function hit(a, h, depth) {
    const eye = new THREE.Vector3(x + 90 * u + a * v, baseY + h, z + 90 * v - a * u);
    const ray = new THREE.Raycaster(eye, new THREE.Vector3(-u, 0, -v));
    const [face] = ray.intersectObject(mesh);
    assert.ok(Math.abs(90 - face.distance - depth) < .01, [a, h, 90 - face.distance]);
    return geometry.attributes.finish.getZ(face.face.a);
  }
  for (let i = -3; i <= 3; i++) {
    const centre = -1 + i * 5.2;
    for (const side of [-1, 1]) assert.ok(hit(centre + side * .97, 6.4, 56.84) > .5);
    for (let j = 1; j < 5; j++) assert.ok(hit(centre + .35, 6.4 + j * 4.44, 56.2) > 0);
  }
  geometry.dispose();
  material.dispose();
});

test('해오름극장 광장의 동심원은 지면 위에 있고 진입로와 겹치지 않는다', () => {
  const { tile, plans, ground } = read('-11_0');
  const plan = plans.find(p => p.name === '국립극장');
  const spec = namsanBuildings.국립극장, parts = new Parts();
  spec.draw(parts, plan.shells, ground);
  const geometry = parts.build(), material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(geometry, material);
  const [u, v] = spec.axis, { point: [cx, cz], baseY } = plan.shells[0];
  for (const road of tile.mobility.roads) {
    for (let i = 1; i < road.ring.length; i++) {
      const [x, z] = road.ring[i - 1], [a, b] = road.ring[i];
      const n = Math.ceil(Math.hypot(a - x, b - z) * 4);
      for (let j = 0; j < n; j++) {
        const dx = x + (a - x) * j / n - cx, dz = z + (b - z) * j / n - cz;
        const across = dx * v - dz * u, out = dx * u + dz * v;
        if (out >= 80 && out <= 116) assert.ok(across < -25.5 + (out - 80) * .19 || across > 24, road.id);
      }
    }
  }
  for (const r of [6, 11, 12.7, 14, 16.5]) for (let i = 0; i < 24; i++) {
    const t = (i + .5) * Math.PI / 12;
    const x = -1 + r * Math.cos(t), z = 98 + r * Math.sin(t);
    const eye = new THREE.Vector3(cx + v * x + u * z, baseY + 3, cz - u * x + v * z);
    const [hit] = new THREE.Raycaster(eye, new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
    assert.ok(hit.point.y > ground(eye.x, eye.z));
    const raised = hit.point.y - (baseY + .13 - .012 * x - .027 * (z - 80));
    assert.ok(Math.abs(raised - ([11, 14].includes(r) ? 0 : .035)) < .002);
  }
  geometry.dispose();
  material.dispose();
});

test('드라마센터 곡면의 유리문, 상부 유리와 안내판이 정면에서 드러난다', () => {
  const { plans, ground } = read('-12_0');
  const plan = plans.find(p => p.name === '드라마센터');
  const spec = namsanBuildings.드라마센터, parts = new Parts();
  spec.draw(parts, plan.shells, ground);
  const geometry = parts.build(), material = new THREE.MeshBasicMaterial();
  const mesh = new THREE.Mesh(geometry, material);
  const [u, v] = spec.axis, { point: [cx, cz], baseY } = plan.shells[0];
  function front(x, y) {
    const eye = new THREE.Vector3(cx + v * x + u * 24, baseY + y, cz - u * x + v * 24);
    const [hit] = new THREE.Raycaster(eye, new THREE.Vector3(-u, 0, -v)).intersectObject(mesh);
    return { depth: 24 - hit.distance, metal: geometry.attributes.finish.getY(hit.face.a),
      light: geometry.attributes.finish.getZ(hit.face.a) };
  }
  for (const x of [-2.3, -.45, .45, 2.3]) {
    const door = front(x, 1.7), upper = front(x, 8.7);
    assert.ok(door.depth > 11 && Math.abs(door.depth - upper.depth) < .01);
    assert.ok(door.light < 0 && upper.light > 0);
    assert.ok(door.metal < .1 && upper.metal < .1);
  }
  assert.ok(front(3.6, 1.8).depth > 12);
  assert.ok(front(4.74, 1.38).depth > 12);
  assert.ok(front(.8, 4.65).depth < spec.plaque.at[2]);
  geometry.dispose();
  material.dispose();
});
