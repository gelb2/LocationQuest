import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { loadMappedScene } from './mapped/load-scene.js';
import { pixelCamera } from './pixel-real/camera.js';
import { castShade, layPlan } from './pixel-real/plan.js';
import { pixelPointer } from './pixel-real/pointer.js';
import { steps } from './pixel-real/projection.js';
import { pixelRoutes } from './pixel-real/routes.js';
import { drawTile } from './pixel-real/tile.js';
import { land, pixelWorld } from './pixel-real/world.js';

const load = region => loadMappedScene(new URL('../public/data/' + region + '/', import.meta.url).href, { fetcher: async url => new Response(await readFile(new URL(url))) });
const data = await load('gyeongan'), world = pixelWorld(data);

test('a 2D tile meets its neighbours without a seam', async () => {
  const hills = pixelWorld(await load('namhansanseong'));
  for (const [scene, metres, left, top] of [[world, .8, -320, 190], [world, 2.4, -60, -40], [hills, 1.2, -330, -260], [hills, .4, -640, -180]]) for (const dusk of [false, true]) {
    const whole = drawTile(scene, { metres, dusk, left, top, width: 128, height: 128 }).pixels;
    const quarter = drawTile(scene, { metres, dusk, left: left + 64, top: top + 64, width: 64, height: 64 }).pixels;
    const different = quarter.filter((pixel, at) => pixel !== whole[(64 + (at >> 6)) * 128 + 64 + at % 64]).length;
    assert.ok(different < quarter.length * .002, metres + ' m: ' + different + ' pixels');
  }
});

test('the 2D map keeps water under a bridge and a street at both ends', () => {
  const bridge = data.mobility.bridges.find(item => item.sourceId === 'bridges/9'), [x, z] = bridge.point, metres = 1;
  const plan = layPlan(world, metres, { x0: Math.round(x) - 60, z0: Math.round(z) - 60, width: 120, height: 120 });
  const kinds = bridge.ring.map(([px, pz]) => [px + (px - x) * .35, pz + (pz - z) * .35]).map(([px, pz]) => plan.kinds[plan.at(px, pz)]);
  assert.equal(plan.kinds[plan.at(x, z)], land.water);
  assert.ok(kinds.some(kind => kind >= land.road && kind <= land.hump));
});

test('shadows of the 2D map fall to the lower right and end with the height of the wall', () => {
  const size = 40, tops = new Float32Array(size * size).fill(-1e3);
  for (let row = 10; row < 14; row++) tops.fill(8, row * size + 10, row * size + 14);
  const shade = castShade({ width: size, height: size, tops }, 1, .92);
  assert.ok(shade[16 * size + 16] > 0);
  assert.ok(shade[8 * size + 8] < 0 && shade[30 * size + 30] < 0);
});

test('the 2D camera zooms by whole steps and stays inside the region', () => {
  // It frames the region and moves as far as its surroundings.
  const { bounds, focus } = data.manifest, camera = pixelCamera({ width: 293, height: 430 }, bounds, undefined, focus), first = camera.snapshot().metres;
  assert.ok((focus[2] - focus[0]) / first < 293 * 1.3);
  camera.zoom(1.2);
  assert.equal(camera.snapshot().metres, steps[steps.indexOf(first) + 1]);
  for (let press = 0; press < 20; press++) camera.zoom(1.2);
  assert.equal(camera.snapshot().metres, steps.at(-1));
  camera.pan(-1e6, -1e6);
  assert.deepEqual(camera.snapshot().project(bounds[2], bounds[3]), [146.5, 215]);
  camera.reset();
  assert.equal(camera.snapshot().metres, first);
});

test('cars cross a bridge on its deck and buildings hide them', () => {
  const bridge = data.mobility.bridges.find(item => item.sourceId === 'bridges/9'), { drives } = pixelRoutes(data, world.ground);
  const over = drives.flat().filter(([x, z]) => Math.hypot(x - bridge.point[0], z - bridge.point[1]) < 12);
  assert.ok(over.length && over.every(([, , y]) => y === bridge.deckY));
  const tower = data.structures.buildings.reduce((a, b) => b.heightM > a.heightM ? b : a), [x, z] = tower.point;
  const { cover } = drawTile(world, { metres: 1.2, dusk: false, left: Math.round(x / 1.2) - 32, top: Math.round((z - tower.baseY * .62) / 1.2) - 32, width: 64, height: 64 });
  assert.equal(cover[32 * 64 + 32], 1);
});

test('two fingers and the wheel zoom the 2D map, and one finger still drags', () => {
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} }), zooms = [], moves = [];
  const close = pixelPointer(canvas, (...move) => moves.push(move), () => {}, factor => zooms.push(factor > 1));
  const event = (name, pointerId, x, y) => canvas.dispatchEvent(Object.assign(new Event(name), { pointerId, clientX: x, clientY: y }));
  event('pointerdown', 1, 100, 100);
  event('pointerdown', 2, 200, 100);
  event('pointermove', 2, 260, 100);
  event('pointermove', 2, 150, 100);
  assert.deepEqual(zooms, [true, false]);
  event('pointerup', 1, 100, 100);
  event('pointerup', 2, 150, 100);
  event('pointerdown', 3, 10, 10);
  event('pointermove', 3, 30, 10);
  event('pointerup', 3, 30, 10);
  assert.deepEqual(moves, [[20, 0]]);
  for (const deltaY of [-40, -40]) canvas.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY }));
  assert.deepEqual(zooms, [true, false, true]);
  close();
});
