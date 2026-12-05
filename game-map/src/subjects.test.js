import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { areaIndex } from './mapped/area-index.js';
import { regions } from './mapped/regions.js';
import { shotsIn } from './mapped/shots.js';
import { stopSites } from './mapped/stop-sites.js';
import { nearShot } from './world-real/director.js';
import { Parts } from './world-real/parts.js';
import { stopSubjects } from './world-real/bus-stops.js';

function scene(id) {
  const base = new URL('../public/data/' + id + '/', import.meta.url), files = readdirSync(base), layer = name => JSON.parse(readFileSync(new URL(files.find(file => file.startsWith(name + '-')), base), 'utf8')).data;
  return { manifest: JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8')), street: layer('street'), structures: layer('structures'), mobility: layer('mobility'), vegetation: layer('vegetation') };
}

test('the map knows the name and the sign number of every place a course photographs', { skip: !existsSync(new URL('../../db/places/', import.meta.url)) }, async () => {
  const { shotRows } = await import('../tools/shots.mjs');
  assert.deepEqual(JSON.parse(readFileSync(new URL('./mapped/shots.json', import.meta.url), 'utf8')), shotRows(), '장소가 바뀌었습니다. node game-map/tools/shots.mjs로 목록을 다시 만드세요.');
});

test('every photographed bus stop stands off the road and outside the buildings, with its own sign', () => {
  for (const { id } of regions) {
    const data = scene(id), sites = stopSites(data), built = areaIndex(data.structures.buildings), road = areaIndex(data.street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'));
    for (const { point: [x, z], kind, name, number } of shotsIn(data.manifest)) {
      if (kind !== '버스정류장') continue;
      const site = sites.find(item => item.name === name && item.number === number && Math.hypot(item.point[0] - x, item.point[1] - z) < 16);
      assert.ok(site, name);
      // The pole stands half a metre behind the kerb.
      const at = site.point.map((value, axis) => value - site.toRoad[axis] * .55);
      assert.ok(!built(...at) && !road(...at), id + ' ' + name);
    }
  }
});

test('a part is a closed solid whose faces look outwards', () => {
  const { position, index } = new Parts().box([1, 2, 3], [4, 5, 6], '#fff', { soft: .01, turn: [.4, .2, .1] });
  let volume = 0;
  for (let at = 0; at < index.length; at += 3) {
    const [a, b, c] = [0, 1, 2].map(corner => position.slice(index[at + corner] * 3, index[at + corner] * 3 + 3));
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok(Math.abs(volume - 6) < .02, String(volume));
});

test('the shot of a stop stands close to it, on the road side and clear of posts', () => {
  const stop = { point: [7, 0], toRoad: [-1, 0], roofed: true, seed: 3 }, street = { ground: () => 5, leafAt: () => -Infinity, posts: [[2, 6]], topAt: (x, z) => Math.abs(x) > 12 && Math.abs(z) < 200 ? 20 : -Infinity };
  for (const narrow of [false, true]) {
    const { eye, target } = nearShot(street, stopSubjects([stop])[0], { narrow, time: 'day' });
    assert.ok(eye[0] < 7 && Math.hypot(eye[0] - target[0], eye[2] - target[2]) < 15 && eye[1] < 9, eye.join());
    const [ax, az] = [target[0] - eye[0], target[2] - eye[2]];
    assert.ok(Math.abs((2 - eye[0]) * az - (6 - eye[2]) * ax) / Math.hypot(ax, az) > .4);
  }
});
