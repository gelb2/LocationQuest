import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { loadMappedRing, loadMappedScene, withRing } from './mapped/load-scene.js';
import { regionFor, regions } from './mapped/regions.js';
import { isBrook, waterLevel } from './mapped/water-level.js';
import { groundSampler } from './mapped/spatial.js';
import { pixelCourses } from './pixel-courses.js';

const fetcher = async url => new Response(await readFile(new URL(url)));
const load = id => loadMappedScene(new URL('../public/data/' + id + '/', import.meta.url).href, { fetcher });
/** The surroundings of a region, checked against the region they belong to. */
async function loadRing(id, scene) {
  const base = new URL('../public/data/' + id + '/', import.meta.url).href, layers = await loadMappedRing(base, scene, { fetcher });
  const { layers: files } = JSON.parse(await readFile(new URL('../public/rings/' + id + '/manifest.json', import.meta.url)));
  return { layers, files: ['manifest.json', ...Object.values(files).map(file => file.file)] };
}

test('every photo point of every course lies on a map', async () => {
  const folder = new URL('../../db/places/', import.meta.url), files = (await readdir(folder)).filter(name => name.endsWith('.json') && !pixelCourses.has(name));
  const places = (await Promise.all(files.map(async name => JSON.parse(await readFile(new URL(name, folder))).places))).flat();
  assert.ok(places.length > 90);
  for (const place of places) {
    const { bbox: [west, south, east, north] } = regionFor(null, place);
    assert.ok(place.longitude > west && place.longitude < east && place.latitude > south && place.latitude < north, place.name);
  }
});

test('the address picks a region by name, by place and otherwise the riverside', () => {
  assert.equal(regionFor('taejeon', { latitude: 37.41069, longitude: 127.257815 }).id, 'taejeon');
  assert.equal(regionFor(null, { latitude: 37.41069, longitude: 127.257815 }).id, 'gyeongan');
  assert.equal(regionFor(null, { latitude: 37.4733, longitude: 127.1811 }).id, 'namhansanseong');
  assert.equal(regionFor('nowhere', undefined).id, 'gyeongan');
  assert.equal(regionFor(null, { latitude: 37.3468404, longitude: 127.1751579 }).id, 'neungpyeong');
  // A spot outside every region opens the nearest one; the map of tiles goes on from there.
  assert.equal(regionFor(null, { latitude: 37.44, longitude: 127.2 }).id, 'mokhyeon');
});

test('every region and its surroundings arrive packed within the download budget, and water stays below its banks', async () => {
  // 2.9 MB in all on a phone, of which the scripts and surface pictures take about 1 MB.
  const budget = 1_900_000;
  for (const { id } of regions) {
    const scene = await load(id), ring = await loadRing(id, scene);
    const files = [...Object.values(scene.manifest.layers).map(layer => 'data/' + id + '/' + layer.file), ...ring.files.map(file => 'rings/' + id + '/' + file)];
    const packed = (await Promise.all(files.map(async file => gzipSync(await readFile(new URL('../public/' + file, import.meta.url)), { level: 9 }).length))).reduce((sum, size) => sum + size, 0);
    assert.ok(packed <= budget, id + ' ' + packed);
    const complete = withRing(scene, ring.layers), ground = groundSampler(complete.elevation), level = waterLevel(complete);
    for (const brook of complete.surface.water.filter(isBrook)) {
      for (const [x, z] of brook.ring) assert.ok(level(x, z) <= Math.max(complete.elevation.waterY, ground(x, z)), brook.id);
    }
  }
});

test('names that could belong to a person are not shown on signs', async () => {
  const scenes = await Promise.all(regions.slice(1).map(({ id }) => load(id)));
  const shops = scenes.flatMap(scene => scene.structures.buildings.flatMap(building => (building.shops ?? []).map(([, name]) => name)));
  assert.ok(shops.length > 900);
  assert.deepEqual(shops.filter(name => /^[김이박최정강조윤장임][가-힣]{2}$/.test(name)), []);
  assert.deepEqual(scenes.flatMap(scene => scene.structures.buildings).filter(building => /주택/.test(building.use ?? '') && building.name), []);
});
