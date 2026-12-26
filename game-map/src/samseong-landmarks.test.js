import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { bongeunsaKind, jinyeomun, mireuk } from './world-real/bongeunsa.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { partsMaterial } from './world-real/parts.js';
import { assembleSeoulBuildings, civicLandmarks, seoulPlans, standsIn } from './world-real/seoul-landmarks.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));

function readTile(id) {
  return tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    const bytes = readFileSync(new URL(`${id}/${name}-${hash.slice(0, 12)}.json.gz`, root));
    return [name, JSON.parse(gunzipSync(bytes))];
  })));
}

test('Bongeunsa draws eleven halls, Jinyeomun, and the Mireuk Buddha', () => {
  const material = partsMaterial('Seoul civic buildings', undefined, [0, -1000, 0]);
  const camera = new THREE.PerspectiveCamera(), target = new THREE.Vector3();
  const visibleModels = group => group.children.filter(mesh => mesh.count > 0 && mesh.geometry.getAttribute('position')?.count > 0);
  const halls = [];
  const figures = [];
  for (const id of ['-6_4', '-6_5']) {
    const data = readTile(id), ground = groundSampler(data.elevation);
    const plans = seoulPlans(data, ground);
    const replaced = new Set(standsIn(plans, data.structures.buildings));
    const temple = civicLandmarks(plans).filter(({ kind }) => kind === bongeunsaKind);
    for (const plan of temple) {
      const group = new THREE.Group();
      const range = makeDetailRange(group);
      assembleSeoulBuildings(group, [plan], data.manifest, ground, material);
      range.add(group);
      const [x, z] = plan.point;
      camera.position.set(x, plan.floor + 4, z + 30);
      range.update(camera, target);
      const [near] = visibleModels(group);
      assert.equal(visibleModels(group).length, 1, plan.name);

      if (plan.thing === mireuk || plan.thing === jinyeomun) {
        figures.push(plan.thing);
        near.geometry.computeBoundingBox();
        const size = near.geometry.boundingBox.getSize(new THREE.Vector3());
        assert.ok(plan.thing === mireuk ? size.y >= 23 : size.x >= 16 && size.z >= 15, plan.name);
        camera.position.z = z + 200;
        range.update(camera, target);
        const far = visibleModels(group);
        assert.equal(far.length, 1, plan.name);
        assert.notEqual(far[0], near, plan.name);
      } else halls.push(plan.name);

      if (plan.thing !== mireuk) {
        assert.ok(plan.shells.length > 0, plan.name);
        for (const { id } of plan.shells) assert.ok(replaced.has(id), id);
      }
    }
  }
  assert.equal(halls.length, 11);
  assert.equal(new Set(halls).size, 11);
  assert.deepEqual(figures.sort(), [jinyeomun, mireuk].sort());
});

test('the GBC site replaces the four old KEPCO buildings and every shed left inside its hoarding', () => {
  const data = readTile('-5_5'), { buildings } = data.structures;
  const plans = seoulPlans(data, groundSampler(data.elevation));
  const site = plans.find(({ thing }) => thing === 'GBC');
  const expected = ['11680000010740', '11680000069470', '11680000195560', '11680000209340']
    .map(id => `gis_buildings/${id}:0`);
  assert.ok(site);
  assert.ok(expected.every(id => buildings.some(item => item.id === id)));
  for (const id of expected) assert.ok(site.removed.includes(id), id);
  // 2026 records still hold thirteen outlines inside the construction site (OSM w503541776).
  assert.equal(site.removed.length, 13);
  const replaced = new Set(standsIn(plans, buildings));
  for (const id of expected) assert.ok(replaced.has(id), id);
});
