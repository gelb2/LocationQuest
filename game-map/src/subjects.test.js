import assert from 'node:assert/strict';
import { allPlaces } from '../tools/shots.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { seat } from './world-real/scenery.js';
import { areaIndex } from './mapped/area-index.js';
import { bridgeSites } from './mapped/bridge-sites.js';
import { withHalls } from './mapped/halls.js';
import { regions } from './mapped/regions.js';
import { modelPoint, shotsIn } from './mapped/shots.js';
import { stopSites } from './mapped/stop-sites.js';
import { arrivalSubjects, nearShot } from './world-real/director.js';
import { Parts } from './world-real/parts.js';
import { stopSubjects } from './world-real/bus-stops.js';
import { civicPlans, civicSubjects } from './world-real/civic.js';
import { hanokPlans } from './world-real/hanok.js';
import { pocketPlans } from './world-real/pocket-parks.js';
import { groundsPlans } from './world-real/grounds.js';
import { groundSampler } from './mapped/spatial.js';
import { pixelCourses } from './pixel-courses.js';

function scene(id) {
  const base = new URL('../public/data/' + id + '/', import.meta.url), files = readdirSync(base), layer = name => JSON.parse(readFileSync(new URL(files.find(file => file.startsWith(name + '-')), base), 'utf8')).data;
  return withHalls({ manifest: JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8')), street: layer('street'), structures: layer('structures'), mobility: layer('mobility'), vegetation: layer('vegetation'), surface: layer('surface'), elevation: layer('elevation') });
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

test('every photographed place has its own subject, and nothing recorded stands in it', () => {
  // A city's places (db/places/<city>) stand on its tiles; seoul-places.test.js checks them there.
  const cityPlaces = new Set(allPlaces().filter(({ city }) => city).map(({ kind, name }) => kind + ' ' + name));
  const pixels = new Set([...pixelCourses].flatMap(file => JSON.parse(readFileSync(new URL('../../db/places/' + file, import.meta.url), 'utf8')).places.map(({ kind, name }) => kind + ' ' + name)));
  const left = new Set(JSON.parse(readFileSync(new URL('./mapped/shots.json', import.meta.url), 'utf8')).map(([, , kind, name]) => kind + ' ' + name).filter(place => !place.startsWith('버스정류장') && !pixels.has(place) && !cityPlaces.has(place)));
  for (const { id } of regions) {
    const data = scene(id), ground = groundSampler(data.elevation), built = areaIndex([...data.structures.buildings, ...data.surface.water]), wet = areaIndex(data.surface.water), found = [];
    for (const { name, run, runs, deck } of bridgeSites(data)) {
      found.push('다리 ' + name);
      assert.equal(runs.length, 2, name);
      // 경안제1교's recorded outline is 40 m long though its record says 180 m. The run then follows the outline.
      const outline = Math.max(...deck.ring.slice(1).map((end, index) => Math.hypot(end[0] - deck.ring[index][0], end[1] - deck.ring[index][1]))), length = Math.min(deck.lengthM ?? outline, outline);
      assert.ok(Math.abs(run.length - length) < length * .45, name + ' ' + run.length);
      // The brook or river comes out below the rail that carries the name.
      assert.ok(Array.from({ length: Math.ceil(run.length) }, (_, far) => [0, 1].map(axis => run.a[axis] + run.along[axis] * far + run.out[axis] * 3)).some(spot => wet(...spot)), name);
    }
    for (const { name, point, court } of pocketPlans(data)) {
      found.push('공원 ' + name);
      assert.ok(court || !built(...point), name);
    }
    for (const { kind, name, height } of civicPlans(data, ground)) {
      found.push(kind + ' ' + name);
      assert.ok(height > 3, name);
    }
    for (const { kind, name } of hanokPlans(data, ground)) found.push(kind + ' ' + name);
    for (const { name } of groundsPlans(data, ground)) found.push(...['공원', '기념물', '섬'].map(kind => kind + ' ' + name));
    for (const place of found) left.delete(place);
  }
  // The split rock is built with its own map.
  assert.deepEqual([...left].sort(), ['바위 곤지암 바위']);
});

test('a main door stands on the building that holds its place, and the terminal opens onto its yard', () => {
  const onRing = ({ ring }, [x, z]) => ring.some(([ax, az], index) => {
    if (!index) return false;
    const [bx, bz] = ring[index - 1], [dx, dz] = [bx - ax, bz - az], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < .3;
  });
  let checked = 0;
  for (const { id } of regions) {
    const data = scene(id), ground = groundSampler(data.elevation), built = areaIndex(data.structures.buildings), street = areaIndex(data.street.roadSurfaces);
    for (const plan of civicPlans(data, ground)) {
      const [x, z] = shotsIn(data.manifest).find(({ name }) => name === plan.name).point, near = item => Math.min(...item.ring.map(([px, pz]) => Math.hypot(px - x, pz - z)));
      // A building the register names after the place holds it, wherever the spot fell.
      const host = data.structures.buildings.find(item => item.name === plan.name) ?? built(x, z) ?? data.structures.buildings.map(item => [near(item), item]).filter(([away]) => away < 4).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (host) { assert.ok(onRing(host, plan.point), plan.name); checked++; }
      if (plan.kind === '버스터미널') for (const out of [4, 8, 12, 16, 20, 24]) assert.ok(!street(plan.point[0] + plan.toRoad[0] * out, plan.point[1] + plan.toRoad[1] * out), plan.name + ' ' + out);
    }
  }
  assert.ok(checked > 3, String(checked));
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

test('a park and a library sharing a pin keep their own entrances', () => {
  const park = { name: '우산각', kind: '공원', point: [6, 0], origin: [0, 0], reach: 12 };
  const library = { name: '서울특별시교육청 동대문도서관', kind: '도서관', point: [43, 0], origin: [0, 0], reach: 12 };
  for (const subject of [park, library]) {
    assert.deepEqual(arrivalSubjects([park, library], [0, 0], [park, library], { title: subject.name }), [subject]);
    assert.deepEqual(arrivalSubjects([park, library], [0, 0], [park, library], { kind: subject.kind }), [subject]);
    assert.deepEqual(arrivalSubjects([park, library], [0, 0], [park, library], { title: 'x', kind: subject.kind }), []);
  }
});

test('a recessed entrance frames the entire sign on a short wall and a long wall', () => {
  for (const width of [5.3, 17]) {
    const plan = { width, height: 10, kind: '공연장', name: '극장', point: [0, 0], origin: [0, 0], floor: 0,
      toRoad: [0, 1], look: { style: 'recess', span: 9, side: 1 } };
    const [subject] = civicSubjects([plan]);
    const stage = { ground: () => 0, posts: [], leafAt: () => -Infinity, topAt: () => -Infinity };
    const { eye, target } = nearShot(stage, subject);
    const distance = Math.hypot(eye[0] - target[0], eye[2] - target[2]);
    assert.ok(distance >= 8 && distance <= 22);
    assert.equal(subject.shown.filter(([, out, up]) => out === 2.56 && up > 4).length, 4);
    for (const [along, out, up] of subject.shown) {
      const pitch = Math.atan2(up - eye[1], Math.hypot(along - eye[0], out - eye[2]));
      assert.ok(Math.abs(pitch - Math.atan2(target[1] - eye[1], distance)) < .35);
    }
  }
});

test('the stop number breaks a tie between two stops of the same name', () => {
  const stops = ['04101', '04102'].map((number, index) => ({ number, name: '상왕십리역', point: [index, 0], toRoad: [0, 1] }));
  const subjects = stopSubjects(stops, true);
  const [match] = arrivalSubjects(subjects, [0, 0], [stops[1]], { title: '상왕십리역 정류장', kind: '버스정류장' });
  assert.equal(match.number, '04102');
  assert.deepEqual(match.target, [0, -.88, 2.42]);
});

test('both Seoul plate types keep their corners inside the middle 70% of the cropped still on a hill', () => {
  for (const roofed of [true, false]) for (const slope of [-.14, .14]) {
    const stop = { point: [0, 0], toRoad: [0, 1], roofed };
    const ground = (x, z) => 10 + slope * (x - z);
    const [subject] = stopSubjects([stop], true, ground);
    const stage = { ground, posts: [], topAt: () => -Infinity, leafAt: () => -Infinity };
    const { eye, target } = nearShot(stage, subject);
    const camera = new PerspectiveCamera(47, 1500 / 900, .8, 9500);
    camera.zoom = subject.zoom;
    camera.updateProjectionMatrix();
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
    const placement = seat(stop, ground, { across: 1.2 });
    const centre = new Vector3(roofed ? -3.05 : 0, 2.42, -.88).applyMatrix4(placement);
    assert.ok(centre.distanceTo(new Vector3(...target)) < 1e-6);
    assert.ok(Math.atan2(Math.abs(eye[2] - centre.z), Math.abs(eye[0] - centre.x)) <= 25 * Math.PI / 180);
    for (const y of [2.02, 2.82]) for (const z of [-1.18, -.58]) {
      const corner = new Vector3(roofed ? -3.05 : 0, y, z).applyMatrix4(placement).project(camera);
      assert.ok(Math.abs(corner.y) * 576 / 520 < .70);
    }
  }
});

test('a second shelter in front of a pole leaves the other face readable', () => {
  const stops = [{ point: [0, 0], toRoad: [0, 1] }, { point: [-4, 0], toRoad: [0, 1], roofed: true }];
  const stage = { ground: () => 0, posts: [], topAt: () => -Infinity, leafAt: () => -Infinity };
  const { eye } = nearShot(stage, stopSubjects(stops, true)[0]);
  assert.ok(eye[0] > 0);
});

test('a named Seoul model within 80 m uses the tile of the model and keeps the original pin', () => {
  const frame = { point: (lon, lat) => [(lon - 126.988389) * 88000, (37.55913 - lat) * 111000] };
  const place = { title: '드라마센터', point: [0, 0] };
  const point = modelPoint(frame, place);
  assert.ok(point[1] > 27 && point[1] < 28);
  assert.deepEqual(place.point, [0, 0]);
  assert.equal(modelPoint(frame, { ...place, point: [0, 150] }), undefined);
});

test('a nearby theatre cannot claim another venue or suppress its entrance', async () => {
  const { shotRows } = await import('../tools/shots.mjs');
  const names = new Set(shotRows().filter(row => row[2] === '공연장').map(row => row[3]));
  for (const name of ['NOL 유니플렉스', '대학로자유극장', '대학로티오엠', '미마지아트센터 물빛극장']) assert.ok(names.has(name));
  const point = [0, 0], focus = { title: '대학로자유극장', kind: '공연장' };
  const neighbour = { point, name: '링크아트센터드림', kind: focus.kind, reach: 80 };
  const own = { ...neighbour, name: focus.title, origin: [1, 0] };
  assert.deepEqual(arrivalSubjects([neighbour], point, [neighbour], focus), []);
  assert.deepEqual(arrivalSubjects([neighbour, own], point, [neighbour], focus), [own]);
});

test('established alternate names keep their own gate and tower', () => {
  for (const [title, name] of [['숭례문(남대문)', '숭례문'], ['남산서울타워', 'N서울타워']]) {
    const gate = { point: [1, 0], reach: 25, name };
    assert.deepEqual(arrivalSubjects([gate], [0, 0], [], { title }), [gate]);
  }
});
