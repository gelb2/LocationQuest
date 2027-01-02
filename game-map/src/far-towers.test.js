// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { mapKind } from './cheat/parts/kinds.js';
import { applyBuildingSettings, partsHash } from './mapped/building-settings.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';
import { unpackBoxes } from './world-real/far-box-file.js';
import { farLandmarks } from './world-real/far-landmarks.js';
import { farTowers } from './world-real/far-towers.js';
import towers from './world-real/far-towers.json' with { type: 'json' };
import { partsModel } from './world-real/factory/index.js';
import { partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, seoulPlans } from './world-real/seoul-landmarks.js';
import { buildFarTowers, farTowerText } from '../tools/build-far-towers.mjs';
import { sceneOf } from '../tools/courses/scenes.mjs';

const city = new URL('../public/cities/seoul/', import.meta.url);
const read = path => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(new URL(path, city))) : readFileSync(new URL(path, city)));
const index = JSON.parse(readFileSync(new URL('tiles/index.json', city))), current = read('buildings/current.json');
const frame = tileFrame(index, 'jongno'), origin = index.regions.jongno;
const named = name => towers.find(tower => tower.name === name);
const names = ['63빌딩', '파크원 타워1', '파크원 타워2', 'Three IFC', 'One IFC', 'Two IFC', '트레이드타워', '종로타워', 'SKY-L65 A', 'SKY-L65 B', 'SKY-L65 C', 'SKY-L65 D', 'SKY-L65 랜드마크타워'];

const tiles = new Map();
function tileData(id) {
  if (!tiles.has(id)) {
    const data = sceneOf(id), file = `buildings/tiles/${id}-${current.tiles[id]}.json`;
    let entries;
    try { entries = read(file); } catch { entries = read(file + '.gz'); }
    applyBuildingSettings(data, entries.buildings);
    tiles.set(id, data);
  }
  return tiles.get(id);
}
const recordOf = (tile, id) => tileData(tile).structures.buildings.find(item => item.id === id + ':0');

// ── 조각이 세우는 모형의 삼각형 ─────────────────────
/** 도형의 삼각형을 조각의 자리와 타워 바닥에서 잰 높이로 돌려준다. */
function trianglesOf(geometry, dy = 0) {
  if (!geometry) return [];
  const at = geometry.attributes.position, order = geometry.index, count = order?.count ?? at.count, out = [];
  for (let i = 0; i < count; i += 3) out.push([0, 1, 2].map(k => { const v = order ? order.getX(i + k) : i + k; return [at.getX(v), at.getY(v) + dy, at.getZ(v)]; }));
  return out;
}
/** 부품 모형은 조각 좌표의 x, z 와 건물 바닥에서 잰 y 로 선다. */
function partsTriangles(tile, id) {
  const item = recordOf(tile, id), hash = partsHash(item.settings);
  const made = partsModel(read(`buildings/models/${hash}.json.gz`), { outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors });
  return [...trianglesOf(made.parts), ...trianglesOf(made.wall)];
}
function namedTriangles(tile, name, base) {
  const data = tileData(tile), ground = groundSampler(data.elevation), plan = seoulPlans(data, ground).find(item => item.name === name);
  const group = new THREE.Group();
  assembleSeoulBuildings(group, [plan], data.manifest, ground, partsMaterial('Seoul civic buildings', undefined, [0, -1000, 0]));
  return group.children.filter(mesh => mesh.isMesh && !mesh.isInstancedMesh).flatMap(mesh => trianglesOf(mesh.geometry, -base));
}
function prismTriangles(tile, id) {
  const item = recordOf(tile, id), out = [];
  item.ring.forEach(([x, z], i) => {
    const [u, v] = item.ring[(i + 1) % item.ring.length];
    out.push([[x, 0, z], [u, 0, v], [u, item.heightM, v]], [[x, 0, z], [u, item.heightM, v], [x, item.heightM, z]]);
  });
  return out;
}
const gis = number => 'gis_buildings/' + number, ngii = code => 'ngii/B0010000000' + code;
/** 타워마다 조각이 실제로 세우는 것과, 벽이 끝나는 높이(바닥에서 잰 m). 마스트와 옥상 설비는 그 위다. */
const real = {
  '63빌딩': { top: 249.6, make: () => partsTriangles('-17_4', gis('11560000073990')) },
  '파크원 타워1': { top: 324.7, make: () => partsTriangles('-18_3', gis('11560000245220')) },
  '파크원 타워2': { top: 258.7, make: () => partsTriangles('-18_3', gis('11560000245190')) },
  'Three IFC': { top: 284, make: () => [...prismTriangles('-18_3', gis('11560000335330')), ...prismTriangles('-18_3', gis('11560000335380'))] },
  'One IFC': { top: 184.5, make: () => prismTriangles('-18_3', gis('11560000335350')) },
  'Two IFC': { top: 176, make: () => prismTriangles('-18_3', gis('11560000335370')) },
  '트레이드타워': { top: 227, make: () => namedTriangles('-6_5', '트레이드타워', named('트레이드타워').base) },
  '종로타워': { top: 133.5, make: () => namedTriangles('-13_-2', '종로타워', named('종로타워').base) },
  'SKY-L65 A': { top: 199.7, make: () => partsTriangles('-7_-3', ngii('SK6WKA')) },
  'SKY-L65 B': { top: 201.7, make: () => [...partsTriangles('-7_-3', ngii('SK6WLB')), ...partsTriangles('-7_-3', 'osm/way/1040459261')] },
  'SKY-L65 C': { top: 188, make: () => partsTriangles('-7_-3', ngii('SK6WND')) },
  'SKY-L65 D': { top: 201.7, make: () => [...partsTriangles('-7_-3', ngii('SK6WRH')), ...partsTriangles('-7_-3', 'osm/way/1040459258')] },
  'SKY-L65 랜드마크타워': { top: 180, make: () => partsTriangles('-7_-3', gis('11230000139360')) },
};

/** 삼각형을 높이 `low`~`high` 로 잘라 남는 점의 가로·세로 범위. */
function extents(triangles, low, high) {
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  const clip = (points, side, limit) => points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length], ina = side * (a[1] - limit) >= 0, inb = side * (b[1] - limit) >= 0, out = ina ? [a] : [];
    if (ina !== inb) { const t = (limit - a[1]) / (b[1] - a[1]); out.push(a.map((v, k) => v + (b[k] - v) * t)); }
    return out;
  });
  for (const triangle of triangles) for (const [x, , z] of clip(clip(triangle, 1, low), -1, high)) {
    box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], z); box[3] = Math.max(box[3], z);
  }
  return box;
}

/** 조각 가운데를 원점에 둔 실루엣의 타워 하나. */
const flatFrame = { middle: () => [0, 0] };
const silhouette = farTowers(flatFrame);
function silhouetteTriangles(name) {
  const at = silhouette.list.findIndex(tower => tower.name === name), { start, end } = silhouette.list[at], { geometry } = silhouette.mesh;
  silhouette.show(1 << at);
  const all = trianglesOf(geometry, -towers[at].base);
  silhouette.show(0);
  return all.slice(0, (end - start) / 3);
}

test('윤곽 파일은 지금의 조각과 같다', () => {
  assert.equal(readFileSync(new URL('./world-real/far-towers.json', import.meta.url), 'utf8'), farTowerText(buildFarTowers()));
});

test('63빌딩, 파크원, IFC, 트레이드타워, 종로타워, 청량리 SKY-L65 가 제 조각과 자리, 바닥 높이를 갖는다', () => {
  assert.deepEqual(towers.map(tower => tower.name), names);
  const expect = {
    '63빌딩': ['-17_4', 15, [[296.8, 18.6]]], '파크원 타워1': ['-18_3', 15, [[127.5, 214.2]]], '파크원 타워2': ['-18_3', 15, [[186.6, 167.5]]],
    'Three IFC': ['-18_3', 15, [[11.5, 391.4], [-37.5, 445.9]]], 'One IFC': ['-18_3', 15, [[25.1, 296]]], 'Two IFC': ['-18_3', 15, [[-79.8, 378.3]]],
    '트레이드타워': ['-6_5', 18.85, [[430.7, 111.4]]], '종로타워': ['-13_-2', 27.9, [[311.3, 121.9]]],
    'SKY-L65 A': ['-7_-3', 15.02, [[49, 150.4]]], 'SKY-L65 B': ['-7_-3', 15, [[-9.3, 164.5]]], 'SKY-L65 C': ['-7_-3', 15, [[-49.9, 211.3]]],
    'SKY-L65 D': ['-7_-3', 15, [[-52, 269.3]]], 'SKY-L65 랜드마크타워': ['-7_-3', 15.23, [[90.1, 78.3]]],
  };
  for (const { name, tile, base, skip } of towers) {
    const [id, ground, points] = expect[name];
    assert.equal(tile, id, name);
    assert.ok(Math.abs(base - ground) < .05, `${name} 바닥 ${base}`);
    assert.equal(skip.length, points.length, name);
    skip.forEach(([x, z], i) => assert.ok(Math.hypot(x - points[i][0], z - points[i][1]) < .1, `${name} ${x},${z}`));
  }
});

test('마스트 끝의 높이', () => {
  const top = name => Math.max(...named(name).solids.flatMap(solid => solid.levels.flatMap(ring => ring.map(point => point[1]))));
  assert.deepEqual(['63빌딩', '파크원 타워1', '파크원 타워2', '트레이드타워'].map(top), [274, 332, 266, 242.2]);
});

for (const name of names) test(`${name}: 조각이 서도 모양이 튀지 않는다 (20m 마다 옆은 1.5m, 꼭대기는 1m)`, () => {
  const { top, make } = real[name], modelled = make(), drawn = silhouetteTriangles(name), wrong = [];
  // 1층의 차양과 현관은 실루엣에 없으므로 20m 부터 잰다. 얇은 마스트는 넓이로 거른다.
  for (let low = 20; low < top - .5; low += 20) {
    const high = Math.min(low + 20, top - .05), want = extents(modelled, low + .05, high), got = extents(drawn, low + .05, high);
    want.forEach((value, i) => { if (Math.abs(value - got[i]) > 1.5) wrong.push(`${low}m ${['서', '동', '북', '남'][i]} 모형 ${value.toFixed(1)} 실루엣 ${got[i].toFixed(1)}`); });
  }
  assert.deepEqual(wrong, []);
  /** 폭 5m 가 넘는 것이 있는 가장 높은 곳. */
  const roofline = triangles => {
    let y = Math.ceil(Math.max(...triangles.flat().map(point => point[1]))) + 1;
    for (; y > 0; y -= .1) { const [west, east, north, south] = extents(triangles, y - .1, y); if (east - west > 5 && south - north > 5) return y; }
    return 0;
  };
  assert.ok(Math.abs(roofline(drawn) - top) <= (name === '63빌딩' ? 1.7 : 1), `실루엣 꼭대기 ${roofline(drawn).toFixed(1)}`);
  assert.ok(modelled.flat().some(point => Math.abs(point[1] - top) <= 1), '모형에 같은 높이가 있다');
});

test('타워 아래의 먼 상자를 빼고 그 옆의 상자는 남긴다', () => {
  const meta = read('far/ground.json'), bytes = readFileSync(new URL('far/' + meta.boxes.file, city));
  const boxes = unpackBoxes(new Uint8Array(bytes), meta.boxes), step = meta.boxes.span / 65535;
  const landmarks = farLandmarks(frame, origin, null);
  const models = landmarks.models;
  const centre = i => [meta.boxes.west + boxes.x[i] * step - origin[0], origin[1] - (meta.boxes.north - boxes.z[i] * step)];
  const near = (x, z, radius) => Array.from({ length: boxes.count }, (_, i) => centre(i)).filter(([a, b]) => Math.hypot(a - x, b - z) < radius);
  const under = (tile, dx, dz) => { const [x, z] = frame.middle(tile); return [x + dx, z + dz]; };
  // 파일의 상자가 실제로 타워 밑에 있었고, 반지름 안의 것은 모두 빠진다.
  for (const tower of farTowers(frame).list) for (const [x, z, radius] of tower.skip) {
    assert.ok(near(x, z, radius).length >= 1, `${tower.name} 밑의 상자`);
    assert.ok(models.some(([, mx, mz, r]) => mx === x && mz === z && r === radius), tower.name);
  }
  const dropped = i => { const [a, b] = centre(i); return models.some(([, x, z, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r); };
  // 콘래드(…335340)와 …335360 은 여느 상자로 남는다.
  for (const [dx, dz] of [[78.53, 356.43], [-19.61, 333.97]]) {
    const [x, z] = under('-18_3', dx, dz), found = Array.from({ length: boxes.count }, (_, i) => i).filter(i => Math.hypot(centre(i)[0] - x, centre(i)[1] - z) < 2);
    assert.ok(found.length >= 1 && found.every(i => !dropped(i)), `${dx},${dz}`);
  }
  landmarks.dispose();
});

test('메시 하나, 재질 하나, 삼각형 1,200개 이하이고 타워를 바꿔 켜도 배열을 새로 만들지 않는다', () => {
  const made = farTowers(frame), { mesh } = made, { geometry, material } = mesh;
  assert.equal(mesh.name, 'Far landmark towers');
  assert.ok(mesh.isMesh && !mesh.isInstancedMesh && !Array.isArray(material));
  assert.equal(mesh.frustumCulled, true);
  assert.equal(mesh.castShadow, false);
  assert.equal(material.map, null);
  assert.ok(geometry.index.count / 3 <= 1200, geometry.index.count / 3 + '삼각형');
  assert.ok(geometry.attributes.position.count < 65535);
  const index = geometry.index, array = index.array, sphere = geometry.boundingSphere;
  for (let i = 0; i < 100; i++) made.show((i * 2654435761 >>> 7) & 0x1fff);
  assert.equal(geometry.index, index);
  assert.equal(index.array, array);
  assert.equal(geometry.boundingSphere, sphere);
  assert.equal(geometry.drawRange.count, Infinity, '유한한 drawRange 는 가림 판정을 끈다');
  made.show(0);
  assert.equal(mesh.visible, false);
});

test('켠 타워의 삼각형만 색인에 남고, 나머지는 넓이가 없다', () => {
  const made = farTowers(frame), { geometry } = made.mesh, at = geometry.attributes.position;
  made.list.forEach((tower, i) => {
    made.show(tower.bit);
    const live = geometry.index.array, length = tower.end - tower.start;
    assert.ok(live.slice(0, length).some(v => v !== 0) && live.slice(length).every(v => v === 0), tower.name);
    const middle = frame.middle(towers[i].tile);
    for (const v of live.slice(0, length)) assert.ok(Math.hypot(at.getX(v) - middle[0], at.getZ(v) - middle[1]) < 960, tower.name);
    assert.ok(geometry.boundingSphere.radius < 400, `${tower.name} 공 ${geometry.boundingSphere.radius.toFixed(0)}m`);
  });
});

test('켠 타워의 공 하나라도 화면에 걸릴 때만 그린다', () => {
  const made = farTowers(frame), [first] = made.list, { center } = first.sphere;
  const frustumTo = (x, y, z) => {
    const camera = new THREE.PerspectiveCamera(50, 1.6, 1, 5000);
    camera.position.set(center.x, center.y, center.z + 1500);
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  };
  made.show(first.bit);
  assert.equal(made.mesh.intersectsFrustum(frustumTo(center.x, center.y, center.z)), true);
  assert.equal(made.mesh.intersectsFrustum(frustumTo(center.x, center.y, center.z + 3000)), false, '등지면 그리지 않는다');
  made.show(0);
  assert.equal(made.mesh.intersectsFrustum(frustumTo(center.x, center.y, center.z)), false);
});

test('제 조각이 선 타워만 꺼지고, 땅에서 조각이 다 서면 한 번도 그리지 않는다', t => {
  const far = farLandmarks(frame, origin, null);
  t.after(() => far.dispose());
  const mesh = far.group.getObjectByName('Far landmark towers');
  const look = (tile, { cells, outer = 800, shown = true }) => {
    const [x, z] = frame.middle(tile), target = { x, z }, corner = [x - 2400, z - 2400];
    far.update(target, outer - 40, outer, cells, corner, 960, shown, 0);
    const live = mesh.geometry.index.array, at = mesh.geometry.attributes.position, seen = new Set();
    for (let i = 0; i < live.length; i += 3) if (live[i] !== live[i + 1]) {
      const px = at.getX(live[i]), pz = at.getZ(live[i]);
      for (const tower of towers) { const [mx, mz] = frame.middle(tower.tile); if (Math.abs(px - mx) < 480 && Math.abs(pz - mz) < 480) seen.add(tower.tile); }
    }
    return { visible: far.group.visible && mesh.visible, seen };
  };
  for (const tile of new Set(towers.map(tower => tower.tile))) {
    const standing = look(tile, { cells: (1 << 25) - 1 });
    assert.ok(!standing.seen.has(tile), `${tile} 조각이 서면 그 타워는 없다`);
    const open = look(tile, { cells: 0 });
    assert.ok(open.visible && open.seen.has(tile), `${tile} 조각이 없으면 타워가 선다`);
    // 가운데 칸(12번) 하나만 섰을 때도 그 조각의 타워만 빠진다.
    assert.ok(!look(tile, { cells: 1 << 12 }).seen.has(tile), tile);
  }
  assert.equal(look('-18_3', { cells: (1 << 25) - 1, outer: 800 }).visible, false, '땅에서 조각이 다 서면 드로우콜이 없다');
  assert.equal(look('-18_3', { cells: 0, shown: false }).visible, false);
});

test('63빌딩의 예전 메시 둘은 없고, 남산과 롯데는 그대로 먼 명소 목록의 앞에 있다', t => {
  const far = farLandmarks(frame, origin, null);
  t.after(() => far.dispose());
  assert.equal(far.group.getObjectByName('63 Building'), undefined);
  assert.equal(far.models[0][3], 25);
  assert.equal(far.models[1][3], 45);
});

test('치트판의 기여도 표는 먼 타워를 먼 건물로 센다', () => {
  assert.equal(mapKind(silhouette.mesh.name), 'farHouses');
});

test('옆면의 법선은 바깥을, 지붕은 위를 보고 감긴 방향이 법선과 같다', () => {
  const made = farTowers(flatFrame), { geometry } = made.mesh, at = geometry.attributes.position, normal = geometry.attributes.normal;
  const point = (attribute, i) => new THREE.Vector3().fromBufferAttribute(attribute, i);
  made.list.forEach(tower => {
    made.show(tower.bit);
    const live = geometry.index.array;
    for (let i = 0; i < tower.end - tower.start; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => point(at, live[i + k])), face = b.sub(a).cross(c.sub(a));
      if (face.length() < 1e-6) continue;
      assert.ok(face.normalize().dot(point(normal, live[i])) > .7, tower.name);
    }
  });
  // 남북·동서가 반듯한 상자 하나(63빌딩의 옥상 설비)로 안팎을 견준다.
  const { end } = made.list[0];
  made.show(made.list[0].bit);
  const live = geometry.index.array, crate = towers[0].solids[1];
  const centre = crate.levels[0].reduce((sum, [x, , z]) => [sum[0] + x / 4, sum[1] + z / 4], [0, 0]);
  let walls = 0;
  for (let i = 0; i < end; i += 3) {
    const a = point(at, live[i]), n = point(normal, live[i]);
    if (Math.abs(n.y) > .5 || !crate.levels.some(ring => ring.some(([x, y, z]) => Math.hypot(a.x - x, a.y - y - towers[0].base, a.z - z) < .01))) continue;
    const corners = [0, 1, 2].map(k => point(at, live[i + k]));
    if (!corners.every(p => crate.levels.some(ring => ring.some(([x, y, z]) => Math.hypot(p.x - x, p.y - y - towers[0].base, p.z - z) < .01)))) continue;
    const middle = corners.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(3);
    assert.ok(n.x * (middle.x - centre[0]) + n.z * (middle.z - centre[1]) > 0, '바깥을 본다');
    walls++;
  }
  assert.equal(walls, 8);
});
