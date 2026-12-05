import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { loadMappedScene } from './mapped/load-scene.js';
import { regionFor, regions } from './mapped/regions.js';
import { isBrook, waterLevel } from './mapped/water-level.js';
import { groundSampler } from './mapped/spatial.js';
import { pixelCourses } from './pixel-courses.js';

const load = id => loadMappedScene(new URL('../public/data/' + id + '/', import.meta.url).href, { fetcher: async url => new Response(await readFile(new URL(url))) });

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
});

test('every region loads within the size of the first one, and its water stays below its banks', async () => {
  const size = manifest => Object.values(manifest.layers).reduce((sum, layer) => sum + layer.bytes, 0);
  const scenes = await Promise.all(regions.map(({ id }) => load(id))), limit = size(scenes[0].manifest);
  for (const scene of scenes) {
    assert.ok(size(scene.manifest) <= limit, scene.manifest.id + ' ' + size(scene.manifest));
    const ground = groundSampler(scene.elevation), level = waterLevel(scene);
    for (const brook of scene.surface.water.filter(isBrook)) {
      for (const [x, z] of brook.ring) assert.ok(level(x, z) <= Math.max(scene.elevation.waterY, ground(x, z)), brook.id);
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
