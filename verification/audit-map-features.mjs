import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fileFetch } from '../game-map/src/file-fetch.js';
import { loadMappedRing, loadMappedScene, withRing } from '../game-map/src/mapped/load-scene.js';
import { containsPoint } from '../game-map/src/mapped/polygon-coverage.js';
import { bridgeRails } from '../game-map/src/mapped/bridge-details.js';
import { groundSampler } from '../game-map/src/mapped/spatial.js';
import { GeometryBatch } from '../game-map/src/world-real/geometry.js';
import { treeAssembly } from '../game-map/src/world-real/vegetation.js';

const region = process.argv[2]?.startsWith('--') ? undefined : process.argv[2];
// LQ_CITY=seoul audits a region of another city: its files are under the city's own path (geodata/cities.json).
const cities = JSON.parse(readFileSync(new URL('../game-map/geodata/cities.json', import.meta.url)));
const cityPath = cities.cities[process.env.LQ_CITY || cities.default].path;
const dataRoot = new URL('../game-map/public/' + cityPath + 'data/' + (region ?? 'gyeongan') + '/', import.meta.url);
const fetcher = fileFetch;
// A region's features past its fixtures are in its surroundings file (public/rings), so both are read.
const core = await loadMappedScene(dataRoot.href, { fetcher });
const scene = withRing(core, await loadMappedRing(dataRoot.href, core, { fetcher }));
const ground = groundSampler(scene.elevation);
const groups = {
  buildings: scene.structures.buildings,
  trees: scene.vegetation.trees,
  bikePaths: scene.mobility.bikePaths,
  bridges: scene.mobility.bridges,
  water: scene.surface.water,
  green: scene.surface.green,
  riverZone: scene.surface.riverZone,
  landmarks: scene.places.landmarks,
};

const headings = ['과제 ID', '분류', '정규화 지물 ID', '원천 ID', '이름'];
const catalog = new URL('./audit-cases.tsv', import.meta.url);
const number = index => 'A' + String(index + 1).padStart(4, '0');
const clean = str => String(str ?? '').replace(/[\t\r\n]/gu, ' ');

function catalogRows() {
  const rows = Object.entries(groups).flatMap(([type, features]) =>
    [...features].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map(feature => [
      type, feature.id, feature.sourceId ?? feature.ref, feature.name || feature.title || '—',
    ]));
  assert.equal(rows.length, 921);
  return rows.map((row, index) => [number(index), ...row].map(clean).join('\t'));
}

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = ring => Math.abs(ring.slice(1).reduce((sum, point, index) =>
  sum + cross(ring[0], ring[index], point), 0)) / 2;
const rounded = value => Math.round(value * 1000) / 1000;

function inspectFloor(feature, sample, spacing) {
  const expectedArea = area(feature.ring) - feature.holes.reduce((sum, hole) => sum + area(hole), 0);
  assert.ok(expectedArea > 0, '원본 외곽에서 구멍을 제외한 면적이 0 이하');
  const batch = new GeometryBatch();
  batch.floor(feature, sample, spacing);
  let actualArea = 0;
  let flat = 0;
  for (let offset = 0; offset < batch.vertices.length; offset += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = batch.vertices.slice(offset, offset + 9);
    assert.ok([ay, by, cy].every(Number.isFinite), '메시 높이가 유효하지 않음');
    const signed = cross([ax, az], [bx, bz], [cx, cz]);
    assert.ok(signed <= 1e-9, '위에서 볼 수 없는 뒤집힌 삼각형');
    if (Math.abs(signed) < 1e-9) {
      flat++;
      continue;
    }
    const centroid = [(ax + bx + cx) / 3, (az + bz + cz) / 3];
    assert.ok(containsPoint(feature, centroid), '삼각형이 외곽 밖이나 구멍 안에 있음');
    actualArea -= signed / 2;
  }
  assert.ok(Math.abs(expectedArea - actualArea) <= Math.max(.01, expectedArea / 10000),
    `외곽 ${rounded(expectedArea)}m²와 메시 ${rounded(actualArea)}m²의 차이가 허용 오차를 넘음`);
  assert.equal(flat, 0, `면적 없는 삼각형 ${flat}개`);
  return { areaM2: rounded(actualArea), triangles: batch.vertices.length / 9 };
}

function inspectTree(tree) {
  const model = treeAssembly(tree);
  const [x, z] = tree.point;
  assert.deepEqual(model.base.toArray(), [x, tree.baseY, z]);
  for (const branch of model.branches) {
    assert.equal(branch.root.x, model.base.x);
    assert.equal(branch.root.z, model.base.z);
    assert.ok(branch.root.y >= model.base.y && branch.root.y <= model.trunk.y,
      '가지 시작이 줄기 바깥에 있음');
    assert.ok(branch.tip.y > branch.root.y && branch.tip.distanceTo(branch.root) > 0,
      '끝이 줄기에 붙거나 시작보다 낮음');
  }
  assert.ok(!scene.surface.water.some(item => containsPoint(item, [x, z])),
    '공공 가로수 위치가 지도 수체 내부에 있음');
  return { baseM: tree.baseY, sourceGroundDeltaM: rounded(tree.baseY - ground(x, z)), branches: model.branches.length };
}

function inspectBridge(bridge) {
  const metrics = inspectFloor(bridge, () => bridge.deckY);
  const rails = bridgeRails(bridge, scene.surface.water);
  for (const rail of rails) {
    const [a, b] = [rail.start, rail.end];
    const span = [b[0] - a[0], b[1] - a[1]];
    const length = Math.hypot(...span);
    assert.ok(length > 0);
    assert.ok(Math.abs(Math.hypot(...rail.normal) - 1) < 1e-8, '난간 면 법선 길이가 1이 아님');
    assert.ok(Math.abs(rail.normal[0] * span[0] + rail.normal[1] * span[1]) < 1e-8,
      '난간 법선이 난간 방향과 수직이 아님');
    let previous = 0;
    for (const post of rail.posts) {
      const from = [post[0] - a[0], post[1] - a[1]];
      const along = (from[0] * span[0] + from[1] * span[1]) / length;
      assert.ok(Math.abs(cross(a, b, post)) < 1e-7 && along > previous && along < length,
        '난간 기둥이 상판 가장자리 바깥에 있거나 순서가 뒤집힘');
      previous = along;
    }
  }
  return { ...metrics, railSpans: rails.length };
}

function inspectLandmark(place) {
  assert.equal(place.use, 'map_landmark');
  assert.equal(place.fieldValidated, false);
  assert.ok(place.wgs84.every(Number.isFinite));
  const parts = Object.values(groups).flat().filter(feature => feature.ring && feature.sourceId === place.ref);
  if (parts.length) {
    assert.ok(parts.some(feature => containsPoint(feature, place.point)), '표시점이 원천 외곽 안에 없음');
  } else if (/^osm\/way\/\d+$/u.test(place.ref)) {
    const reader = fileURLToPath(new URL('./read-osm-way.py', import.meta.url));
    const archive = fileURLToPath(new URL('../game-map/geodata/' + scene.manifest.sources.osm.archive, import.meta.url));
    const way = JSON.parse(execFileSync('python3', [reader, archive, place.ref.split('/').at(-1)], { timeout: 4000 }));
    assert.equal(way.name, place.title);
    assert.deepEqual(way.ring[0], way.ring.at(-1));
    assert.ok(containsPoint({ ring: way.ring, holes: [] }, place.wgs84), '표시점이 원본 OSM 주차장 외곽 밖에 있음');
  } else {
    assert.fail('표시점에 대응하는 원천 외곽을 찾을 수 없음');
  }
  return { reference: place.ref, positionM: place.point, verificationUse: place.use };
}

const inspect = {
  buildings: feature => inspectFloor(feature, () => feature.baseY + feature.heightM),
  trees: inspectTree,
  bikePaths: feature => inspectFloor(feature, ground, 18),
  bridges: inspectBridge,
  water: feature => inspectFloor(feature, () => 0),
  green: feature => inspectFloor(feature, ground, 18),
  riverZone: feature => inspectFloor(feature, ground, 18),
  landmarks: inspectLandmark,
};

if (process.argv[2] === '--list') {
  process.stdout.write([headings.join('\t'), ...catalogRows()].join('\n') + '\n');
} else if (region) {
  let failed = 0, total = 0;
  for (const [type, features] of Object.entries(groups)) for (const feature of features) {
    total++;
    try {
      inspect[type](feature);
    } catch (error) {
      failed++;
      console.log(JSON.stringify({ type, featureId: feature.id, status: 'fail', error: error.message }));
    }
  }
  console.error(`${region} ${scene.manifest.revision}: ${total - failed} 통과, ${failed} 실패`);
  if (failed) process.exitCode = 1;
} else {
  const [header, ...rows] = readFileSync(catalog, 'utf8').trimEnd().split('\n');
  assert.equal(header, headings.join('\t'));
  assert.equal(rows.length, 921);
  const lookup = Object.fromEntries(Object.entries(groups).map(([type, features]) =>
    [type, new Map(features.map(feature => [feature.id, feature]))]));
  const seen = new Set();
  let failed = 0;
  for (const [index, row] of rows.entries()) {
    const [id, type, featureId, sourceId] = row.split('\t');
    assert.equal(id, number(index));
    assert.ok(!seen.has(featureId), featureId);
    seen.add(featureId);
    // A source outline that a narrower extent once cut into parts is whole now that the region reaches 800 m around it.
    // Its part is then checked as the one feature left of that source.
    const whole = groups[type]?.filter(item => (item.sourceId ?? item.ref) === sourceId);
    const feature = lookup[type]?.get(featureId) ?? (whole?.length === 1 ? whole[0] : undefined);
    try {
      assert.ok(feature, '고정 과제 지물을 현재 장면에서 찾을 수 없음');
      assert.equal(feature.sourceId ?? feature.ref, sourceId);
      console.log(JSON.stringify({ id, featureId, status: 'pass', ...(feature.id === featureId ? {} : { checkedId: feature.id }), ...inspect[type](feature) }));
    } catch (error) {
      failed++;
      console.log(JSON.stringify({ id, featureId, status: 'fail', error: error.message }));
    }
  }
  console.error(`경안천 ${scene.manifest.revision}: ${921 - failed} 통과, ${failed} 실패`);
  if (failed) process.exitCode = 1;
}
