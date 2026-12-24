import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { areaIndex } from './mapped/area-index.js';
import { cityFor } from './mapped/city.js';
import { readJson } from './mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from './mapped/load-tiles.js';
import { walkShapes } from './mapped/walk-lines.js';
import { makeCrowd, walkSteps } from './world-real/walkers.js';

const options = { fetcher: async url => new Response(await readFile(new URL(url))) };
const base = new URL(cityFor(new URLSearchParams({ city: 'seoul' })).path || './', new URL('../public/', import.meta.url)).href;
const run = steps => { let made = steps.next(); while (!made.done) made = steps.next(); return made.value; };
const flat = () => 0, still = [0, 0];
const empty = () => ({ manifest: { bounds: [-480, -480, 480, 480] }, structures: { buildings: [] }, mobility: { roads: [], bikePaths: [] }, street: { roadSurfaces: [], crosswalks: [] } });
const above = (x, y, z, fov = 50) => { const camera = new THREE.PerspectiveCamera(fov, 1, .1, 2000); camera.position.set(x, y, z); camera.lookAt(x, 0, z); return camera; };

/** 한 줄로 놓인 보도 하나. */
function street(length) {
  const data = empty();
  data.street.roadSurfaces.push({ role: 'sidewalk', holes: [], ring: [[-length / 2, 5], [length / 2, 5], [length / 2, 9], [-length / 2, 9], [-length / 2, 5]] });
  data.street.roadSurfaces.push({ role: 'road_surface', holes: [], ring: [[-length / 2, -4], [length / 2, -4], [length / 2, 5], [-length / 2, 5], [-length / 2, -4]] });
  data.mobility.roads.push({ role: 'secondary', recorded: true, widthM: 9, centerlines: [[[-length / 2, .5], [length / 2, .5]]] });
  return data;
}

for (const [name, id] of [['홍대', '-18_0'], ['강남역', '-9_7'], ['을지로', '-12_-1']]) test(`${name} 사람은 보도에만 서고 차도와 건물 안에 들지 않는다`, async () => {
  const index = await loadTileIndex(base, options), { bytes } = await loadTile(base, index, id, options);
  const data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([key, value]) => [key, readJson(value)])));
  const walks = run(walkSteps(data, flat, { streets: true })), crowd = makeCrowd(4000);
  assert.ok(walks.reduce((sum, { length }) => sum + length, 0) > 8000);
  crowd.add(id, still, walks, flat);
  const { foot, closed } = walkShapes(data), onFoot = areaIndex(foot), shut = areaIndex(closed), { array } = crowd.mesh.instanceMatrix;
  let seen = 0, off = 0;
  for (const [x, z] of [[0, 0], [-300, -300], [300, -300], [-300, 300], [300, 300]]) for (let second = 0; second < 40; second += 4) {
    crowd.update(second, above(x, 100, z, 110));
    for (let i = 0; i < crowd.mesh.count; i++) {
      const px = array[i * 16 + 12], pz = array[i * 16 + 14];
      seen++;
      if (shut(px, pz) || !onFoot(px, pz)) off++;
    }
  }
  assert.ok(seen > 1000);
  // 0.5m 격자의 가장자리에서 한두 점이 이음매에 걸린다.
  assert.ok(off <= seen * .001, `${off} / ${seen}`);
  crowd.dispose();
});

test('가까운 사람만 올리고 그리며 매 프레임 같은 배열을 다시 쓴다', () => {
  const walks = run(walkSteps(street(900), flat, { streets: true })), crowd = makeCrowd(200), { mesh } = crowd;
  crowd.add('a', still, walks, flat);
  crowd.update(0, above(0, 40, 7));
  const near = mesh.count, range = mesh.instanceMatrix.updateRanges[0], { array } = mesh.instanceMatrix;
  assert.ok(near > 0 && near < crowd.counts().people / 4);
  assert.equal(range.count, near * 16);
  for (let i = 0; i < near; i++) assert.ok(Math.hypot(array[i * 16 + 12], 40, array[i * 16 + 14] - 7) < 180);
  mesh.instanceMatrix.updateRanges.length = 0; // 올린 뒤 three가 비운다.
  crowd.update(1, above(100, 40, 7));
  assert.equal(mesh.instanceMatrix.updateRanges[0], range);
  assert.equal(mesh.instanceMatrix.array, array);
  crowd.update(1, above(0, 400, 7));
  assert.equal(mesh.visible, false, '높이 뜬 카메라에서는 그리지 않는다');
  crowd.update(1, above(0, 40, 7));
  crowd.remove('a');
  crowd.update(1, above(0, 40, 7));
  assert.equal(mesh.count, 0);
  crowd.dispose();
});

test('길 끝에서 돌아설 때 자리와 방향이 끊기지 않는다', () => {
  const [walk] = run(walkSteps(street(40), flat, { streets: true })), crowd = makeCrowd(4);
  walk.people = [{ start: 0, speed: 1, wide: .6, seed: 1 }];
  crowd.add('a', still, [walk], flat);
  const { array } = crowd.mesh.instanceMatrix, camera = above(0, 60, 7);
  let last;
  for (let second = 0; second < walk.length * 2 + 3; second += .05) {
    crowd.update(second, camera);
    assert.equal(crowd.mesh.count, 1);
    const now = [array[12], array[14], Math.atan2(array[2], array[0])];
    if (last) {
      assert.ok(Math.hypot(now[0] - last[0], now[1] - last[1]) < .12);
      assert.ok(Math.abs(Math.sin((now[2] - last[2]) / 2)) < .1);
    }
    last = now;
  }
  crowd.dispose();
});

test('탱크가 오면 비켜서고, 비켜설 곳이 없으면 그리지 않는다', () => {
  const [walk] = run(walkSteps(street(40), flat, { streets: true })), crowd = makeCrowd(4), camera = above(0, 60, 7);
  walk.people = [{ start: 20, speed: 1, wide: .1, seed: 1 }];
  let out = [3, 20, 0];
  crowd.add('a', still, [walk], flat, (x, z, to) => { to[0] = out[0]; to[1] = out[1]; to[2] = out[2]; return true; });
  crowd.update(0, camera);
  assert.deepEqual([...crowd.mesh.instanceMatrix.array.slice(12, 15)], [3, 0, 20]);
  out = [1e6, 0, 0];
  crowd.update(0, camera);
  assert.equal(crowd.mesh.count, 0);
  crowd.dispose();
});
