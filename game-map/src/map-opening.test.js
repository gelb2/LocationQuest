import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { fileFetch } from './file-fetch.js';
import { areaIndex } from './mapped/area-index.js';
import { cityFor } from './mapped/city.js';
import { livePlaces } from './mapped/live-places.js';
import { loadMappedRing, loadMappedScene, loadRegionPlaces, readJson, withRing } from './mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';
import { walkingNetwork, walkingRoute } from './mapped/walking-route.js';
import { openingPlaces, pixelCamera } from './pixel-real/camera.js';
import { rise, stepFor, steps } from './pixel-real/projection.js';
import { namsanBoard, boardSides } from './world-real/namsan-board.js';
import { mappedCamera } from './world-real/camera.js';
import { nearShot } from './world-real/director.js';
import { roadHeight } from './world-real/road-height.js';
import { makeRouteLine } from './world-real/route-line.js';
import { namsanTowerMeshes, namsanTowerPlan, namsanTowerSubject } from './world-real/street-buildings/namsan-tower.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const root = new URL('../public/', import.meta.url);
const options = { fetcher: fileFetch };
const cityAt = city => cityFor(new URLSearchParams({ city }));
const cityBase = city => new URL(city.path || './', root).href;
const regionBase = (city, id) => cityBase(city) + 'data/' + id + '/';

async function readTile(base, index, id) {
  const { bytes } = await loadTile(base, index, id, options);
  return tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([key, value]) => [key, readJson(value)])));
}

test('locating on the tiled Gwangju map draws a walk with the tile road and bridge heights', async () => {
  const city = cityAt('gwangju'), base = cityBase(city), region = 'gyeongan';
  const [index, lite, streets] = await Promise.all([
    loadTileIndex(base, options), loadRegionPlaces(regionBase(city, region), options), loadMappedScene(regionBase(city, region), options),
  ]);
  assert.equal(lite.mobility, undefined);
  const frame = tileFrame(index, region), live = livePlaces(lite, new URLSearchParams({ spot: '37.4138227,127.2602331' }), {
    point: frame.point,
    holds: (x, z) => Boolean(index.tiles[frame.at(x, z)]),
  });
  assert.ok(live.locate({ latitude: 37.4132, longitude: 127.2596 }));
  const { points } = walkingRoute(walkingNetwork(streets.mobility, streets.street.crosswalks), live.self.point, live.mission.point);
  const id = frame.at(...live.mission.point), [ox, oz] = frame.middle(id);
  const tile = await readTile(base, index, id), deck = tile.mobility.bridges.find(bridge => bridge.sourceId === 'bridges/9');
  const { roadAt } = tileGrounds(tile), surface = roadHeight(tile, roadAt);
  const scene = new THREE.Scene(), line = makeRouteLine(scene, { levels: (x, z) => surface.levels(x - ox, z - oz) });
  try {
    line.show(points);
    line.follow({ isPerspectiveCamera: false, zoom: 1 });
    const group = scene.children[0], vertices = group.children[0].geometry.attributes.position;
    assert.ok(group.visible && vertices.count > 0);
    assert.ok(vertices.array.some((value, i) => i % 3 === 1 && Math.abs(value - deck.deckY - .3) < .001));
  } finally {
    line.dispose();
  }
});

test('N Seoul Tower keeps the four recessed glass rows and the full mast in one mesh', () => {
  const group = new THREE.Group();
  const { top, material } = namsanTowerMeshes(group, { x: 0, z: 0, base: 0 }, () => 0, null);
  assert.equal(group.children.length, 1);
  const { geometry } = group.children[0];
  geometry.computeBoundingBox();
  assert.equal(top, 236.7);
  assert.ok(Math.abs(geometry.boundingBox.max.y - top) < .001);
  const { position, finish, shaftLight } = geometry.attributes;
  assert.equal(position.count, shaftLight.count);
  const rows = new Set();
  for (let i = 0; i < position.count; i++) {
    if (finish.getZ(i) >= 0) continue; // Only glazing emits warm light at dusk.
    const y = position.getY(i);
    const row = [[102, 104.6], [109.1, 111.7], [117.15, 119.3], [122.65, 124.8]]
      .findIndex(([start, end]) => y >= start - .001 && y <= end + .001);
    assert.ok(row >= 0);
    assert.ok(Math.hypot(position.getX(i), position.getZ(i)) < (row < 2 ? 15.4 : 13.2));
    rows.add(row);
  }
  assert.equal(rows.size, 4);
  geometry.dispose();
  material.dispose();
});

test('Namsan board clips the city at the tower and fits the cut faces on either screen', async () => {
  const index = await loadTileIndex(cityBase(cityAt('seoul')), options);
  const frame = tileFrame(index, 'namsan'), board = namsanBoard(index, frame);
  const { center, base, ids, planes } = board;
  const expected = Object.keys(index.tiles).filter(id => {
    const [x, z] = frame.middle(id);
    return Math.abs(x - center.x) < 1000 + frame.half && Math.abs(z - center.z) < 1000 + frame.half;
  });
  assert.deepEqual(new Set(ids), new Set(expected));
  assert.equal(ids.length, 9);
  const [ox, oz] = frame.middle(frame.at(center.x, center.z));
  const plan = namsanTowerPlan(await readTile(cityBase(cityAt('seoul')), index, frame.at(center.x, center.z)), index.grid);
  assert.ok(Math.hypot(center.x - ox - plan.x, center.z - oz - plan.z) < .001);
  for (const plane of planes) assert.equal(plane.distanceToPoint(center), 1000);
  const sides = boardSides(board, () => 60);
  assert.equal(sides.geometry.groups.length, 0);
  sides.geometry.computeBoundingBox();
  const size = sides.geometry.boundingBox.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x - 2000) < .001 && Math.abs(size.z - 2000) < .001);
  assert.equal(sides.geometry.boundingBox.min.y, base.y);
  sides.geometry.dispose();
  sides.material.dispose();

  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
  const controls = mappedCamera(canvas, [-900, -900, 900, 900], {
    board, reduced: true, ground: () => 250, free: true, changed() {},
  });
  for (const [width, height] of [[390, 844], [1480, 1000], [1920, 900]]) {
    controls.resize(width, height);
    controls.reset();
    const { camera } = controls;
    camera.updateMatrixWorld();
    assert.ok(camera.isOrthographicCamera);
    assert.ok(controls.target.distanceTo(center) < .001);
    const offset = camera.position.clone().sub(center);
    assert.ok(Math.abs(Math.asin(offset.y / offset.length()) - .64) < 1e-6);
    assert.ok(Math.abs(Math.atan2(offset.x, offset.z) + Math.PI / 6) < 1e-6);
    for (const dx of [-1000, 1000]) for (const dz of [-1000, 1000]) for (const y of [base.y, 210]) {
      const p = new THREE.Vector3(center.x + dx, y, center.z + dz).project(camera);
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1);
    }
  }
  controls.dispose();
  const east = mappedCamera(canvas, [-900, -900, 900, 900], {
    board, azimuth: 120, reduced: true, ground: () => 250, free: true, changed() {},
  });
  east.reset();
  const offset = east.camera.position.clone().sub(center);
  assert.ok(Math.abs(Math.atan2(offset.x, offset.z) - Math.PI / 3) < 1e-6);
  east.dispose();
});

test('N Seoul Tower close view clears terrain and fits the mast and the whole plaza', async () => {
  const city = cityAt('seoul'), base = cityBase(city), region = 'namsan';
  const [index, lite] = await Promise.all([loadTileIndex(base, options), loadRegionPlaces(regionBase(city, region), options)]);
  const frame = tileFrame(index, region), pin = lite.places.landmarks.find(place => place.title === 'N서울타워');
  const id = frame.at(...pin.point), [ox, oz] = frame.middle(id);
  const tile = await readTile(base, index, id), ground = groundSampler(tile.elevation), buildingAt = areaIndex(tile.structures.buildings);
  const topAt = (x, z) => {
    const item = buildingAt(x, z);
    return item ? item.baseY + item.heightM : -Infinity;
  };
  const plan = namsanTowerPlan(tile, index.grid), subject = namsanTowerSubject(plan, ground);
  assert.ok(Math.hypot(ox + plan.x - pin.point[0], oz + plan.z - pin.point[1]) < subject.reach);
  const [west, north, east, south] = lite.manifest.focus;
  assert.ok(Math.hypot(ox + plan.x - (west + east) / 2, oz + plan.z - (north + south) / 2) < subject.reach);
  const stage = { ground, topAt, leafAt: () => -Infinity, posts: [] };
  for (const aspect of [16 / 9, 9 / 16]) {
    const narrow = aspect < 1, canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
    const cameraControl = mappedCamera(canvas, [west - ox, north - oz, east - ox, south - oz], {
      narrow, reduced: true, ground, free: true, roofAt: topAt, changed() {},
      shot: () => nearShot(stage, subject, { narrow }),
    });
    try {
      cameraControl.resize(aspect * 720, 720);
      cameraControl.reset();
      cameraControl.focus({ ...pin, point: [pin.point[0] - ox, pin.point[1] - oz] });
      cameraControl.detailView();
      const camera = cameraControl.camera, { x, y, z } = camera.position;
      assert.ok(y > Math.max(ground(x, z), topAt(x, z)) + 7);
      camera.updateMatrixWorld();
      for (const point of [[plan.x, plan.base + 236.7, plan.z], ...plan.item.ring.map(([px, pz]) => [px, plan.base, pz])]) {
        const projected = new THREE.Vector3(...point).project(camera);
        assert.ok(Math.abs(projected.x) < .95 && Math.abs(projected.y) < .95 && Math.abs(projected.z) < 1, JSON.stringify({ aspect, point, projected }));
      }
    } finally {
      cameraControl.dispose();
    }
  }
});

test('the opening 2D view keeps all of the Gwanghwamun label on screen', async () => {
  const city = cityAt('seoul'), region = city.regions.find(entry => entry.id === 'jongno');
  const { manifest, elevation, places } = await loadMappedScene(regionBase(city, region.id), options);
  const featured = openingPlaces(city, region, places.landmarks);
  assert.deepEqual(featured.map(place => place.title), ['광화문', '창덕궁', '인사동길', '조계사']);
  const [gate] = featured, ground = groundSampler(elevation);
  for (const [width, height, scale] of [[960, 600, 2], [390, 480, 2], [320, 380, 2], [390, 480, 4]]) {
    const canvas = { clientWidth: width, width: Math.ceil(width / scale) + 1, height: Math.ceil(height / scale) + 1 };
    const camera = pixelCamera(canvas, manifest.bounds, ground, manifest.focus, featured);
    for (const reset of [false, true]) {
      if (reset) { camera.pan(120, -80); camera.reset(); }
      const [x, y] = camera.snapshot().project(...gate.point, gate.baseY).map(value => value * scale);
      assert.ok(x > 30 && x < width - 30 && y > 24 * scale + 24 && y < height - 8, [width, height, scale, x, y].join());
    }
  }
});

test('Gwangju starts at the existing 2D center and zoom even where it has featured places', async () => {
  const city = cityAt('gwangju');
  for (const region of city.regions.filter(({ id }) => ['gyeongan', 'songjeong'].includes(id))) {
    const { manifest, elevation, places } = await loadMappedScene(regionBase(city, region.id), options);
    const featured = openingPlaces(city, region, places.landmarks), ground = groundSampler(elevation);
    assert.deepEqual(featured, []);
    const [west, north, east, south] = manifest.focus;
    const center = [(west + east) / 2, (north + south) / 2];
    for (const canvas of [{ width: 460, height: 320 }, { width: 196, height: 240 }]) {
      const view = pixelCamera(canvas, manifest.bounds, ground, manifest.focus, featured).snapshot();
      assert.equal(view.metres, steps[stepFor(manifest.focus, canvas.width, canvas.height)]);
      assert.equal(view.left, center[0] / view.metres - canvas.width / 2);
      assert.equal(view.top, (center[1] - ground(...center) * rise) / view.metres - canvas.height / 2);
    }
  }
});

test('Namsan summit furniture and station stay within the 110k triangle limit', async () => {
  const { Parts } = await import('./world-real/parts.js');
  const { seoulPlans } = await import('./world-real/seoul-landmarks.js');
  const { drawSummit } = await import('./world-real/namsan-summit.js');
  const base = cityBase(cityAt('seoul')), index = await loadTileIndex(base, options);
  const frame = tileFrame(index, 'namsan'), id = frame.at(...frame.point(126.987654, 37.551667));
  const tile = await readTile(base, index, id), ground = groundSampler(tile.elevation);
  const plans = seoulPlans(tile, ground).filter(p => ['팔각정', '봉수대', '케이블카'].includes(p.kind));
  assert.equal(plans.length, 3);
  const parts = new Parts();
  for (const plan of plans) drawSummit(parts, plan, ground);
  assert.ok(parts.position.every(Number.isFinite));
  assert.ok(parts.index.length / 3 <= 110000);
});

test('Palgakjeong visitors remain on the paved surface outside the steps', async () => {
  const { makeWalkers } = await import('./world-real/walkers.js');
  const { onSummitPlaza } = await import('./world-real/namsan-summit.js');
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const tick = makeWalkers(group, { street: { roadSurfaces: [] }, mobility: { roads: [] } }, () => -10, { point: [0, 0] }, () => 1);
  const [people] = group.children, matrix = new THREE.Matrix4();
  camera.position.y = 70;
  camera.lookAt(0, 0, 0);
  for (let second = 0; second < 60; second++) {
    tick(second, camera);
    const { drawn } = tick.counts();
    assert.equal(drawn, 10);
    for (let i = 0; i < drawn; i++) {
      people.getMatrixAt(i, matrix);
      const [x, y, z] = matrix.elements.slice(12);
      assert.ok(onSummitPlaza(x, z) && Math.hypot(x, z) > 8);
      assert.ok(Math.abs(y - 1.15) < .001);
    }
  }
  people.material.dispose();
  people.dispose();
});

for (const decoded of [false, true]) test(`조각을 그린 뒤에도 받은 자료를 재사용한다 (${decoded ? '서버가 푼 자료' : '압축 자료'})`, async () => {
  const base = cityBase(cityAt('seoul')), index = await loadTileIndex(base, options);
  const id = '-12_-1', packedLayers = new Map(), requests = [];
  const fetcher = async url => {
    requests.push(url);
    const response = await options.fetcher(url);
    return decoded && url.endsWith('.gz') ? new Response(gunzipSync(await response.bytes())) : response;
  };
  const load = () => loadTile(base, index, id, { fetcher, packedLayers });
  const first = await load();
  assert.equal(packedLayers.size, 7);
  const drawn = structuredClone(first.bytes, { transfer: Object.values(first.bytes).map(layer => layer.buffer) });
  assert.equal(first.bytes.surface.byteLength, 0);
  assert.deepEqual((await load()).bytes, drawn);
  assert.equal(requests.length, 7);
  // 도착한 순서가 아니라 이름으로 고른다. 두 층 모두 해시로만 걸러지는 JSON이다.
  const [a, b] = ['mobility', 'surface'].map(name => [...packedLayers.keys()].find(url => url.includes(`/${name}-`)));
  assert.ok(a && b, [...packedLayers.keys()].join());
  packedLayers.set(a, packedLayers.get(b));
  await assert.rejects(load, /해시/);
  packedLayers.clear();
  assert.deepEqual((await load()).bytes, drawn);
  assert.equal(requests.length, 14);
});

test('남산과 종로는 지도 목록 없이 열 때 빈 둘레를 건물 자료로 넘기지 않는다', async () => {
  for (const id of ['namsan', 'jongno']) {
    const base = regionBase(cityAt('seoul'), id);
    const manifest = readJson(await readFile(new URL('manifest.json', base)));
    const scene = { manifest, structures: { buildings: [] } };
    const ring = await loadMappedRing(base, scene, options);
    assert.equal(ring, null);
    assert.equal(withRing(scene, ring).structures, scene.structures);
  }
});

test('탑 몸통은 한 번만 만들고, 세운 자리가 달라도 서로의 좌표를 바꾸지 않는다', () => {
  const [first, second, again] = [[0, 0, 0], [30, -20, 254], [0, 0, 0]].map(([x, z, base]) => {
    const group = new THREE.Group();
    namsanTowerMeshes(group, { x, z, base }, () => 0, null);
    return group.children[0].geometry;
  });
  assert.deepEqual(first.attributes.position.array, again.attributes.position.array);
  assert.notEqual(first.attributes.position.array.buffer, again.attributes.position.array.buffer);
  assert.ok(Math.abs(second.attributes.position.getY(0) - first.attributes.position.getY(0) - 254) < .001);
  assert.deepEqual(first.index.array, second.index.array);
});
