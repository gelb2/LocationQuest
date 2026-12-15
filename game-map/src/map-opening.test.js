import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { areaIndex } from './mapped/area-index.js';
import { cityFor } from './mapped/city.js';
import { livePlaces } from './mapped/live-places.js';
import { loadMappedScene, loadRegionPlaces, readJson } from './mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';
import { walkingNetwork, walkingRoute } from './mapped/walking-route.js';
import { openingPlaces, pixelCamera } from './pixel-real/camera.js';
import { rise, stepFor, steps } from './pixel-real/projection.js';
import { mappedCamera } from './world-real/camera.js';
import { nearShot } from './world-real/director.js';
import { roadHeight } from './world-real/road-height.js';
import { makeRouteLine } from './world-real/route-line.js';
import { namsanTowerMeshes, namsanTowerPlan, namsanTowerSubject } from './world-real/street-buildings/namsan-tower.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const root = new URL('../public/', import.meta.url);
const options = { fetcher: async url => new Response(await readFile(new URL(url))) };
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
  const scene = new THREE.Scene(), line = makeRouteLine(scene, (x, z) => surface(x - ox, z - oz));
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
  assert.deepEqual(featured.map(place => place.title), ['광화문']);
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
