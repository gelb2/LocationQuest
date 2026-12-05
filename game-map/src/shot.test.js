import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { profiles, regionLight } from './lighting.js';
import { dayTimeNow, dayTimes } from './mapped/day-time.js';
import { mappedCamera } from './world-real/camera.js';
import { frameShot, lightShot } from './world-real/director.js';

test('the map follows the sun over Gwangju in winter and summer', () => {
  const at = time => dayTimeNow(new Date(time + ':00+09:00'));
  assert.deepEqual(['2026-12-05T03:00', '2026-12-05T08:30', '2026-12-05T12:30', '2026-12-05T16:50', '2026-12-05T21:00'].map(at), ['night', 'dawn', 'day', 'dusk', 'night']);
  assert.deepEqual(['2026-06-21T05:40', '2026-06-21T10:00', '2026-06-21T19:20', '2026-06-21T23:00'].map(at), ['dawn', 'day', 'dusk', 'night']);
  assert.deepEqual(Object.keys(dayTimes), Object.keys(profiles.region));
});

// A street 20 m wide that runs north and south between two rows of houses.
const street = { ground: () => 5, leafAt: () => -Infinity, posts: [], topAt: (x, z) => Math.abs(x) > 10 && Math.abs(x) < 40 && Math.abs(z) < 200 ? 20 : -Infinity };

test('a shot stands in the open, sees its place and has the sun to the upper left', () => {
  const place = [7, 5, 0], eye = frameShot(street, place);
  assert.ok(Math.abs(eye[0]) < 10 && eye[1] < 16, eye.join());
  const camera = new PerspectiveCamera(47, 1.5, .8, 2000);
  camera.position.set(...eye);
  camera.lookAt(...place);
  camera.updateMatrixWorld();
  for (const time of Object.keys(dayTimes)) for (const { sun } of [lightShot(street, time, eye, place), regionLight(time, { along: [place[0] - eye[0], place[2] - eye[2]] })]) {
    const seen = new Vector3(...place).addScaledVector(new Vector3(...sun.position), 8).project(camera), middle = new Vector3(...place).project(camera);
    assert.ok(seen.x < middle.x && seen.y > middle.y, time);
  }
});

test('the flight to a place starts above the neighbourhood and any touch ends it at the shot', () => {
  const open = reduced => {
    const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
    const view = mappedCamera(canvas, [-300, -300, 300, 300], { compact: false, reduced, ground: () => 5, changed() {}, shot: ({ x, y, z }) => ({ eye: frameShot(street, [x, y, z]), target: [x, y, z] }) });
    view.reset();
    view.focus({ point: [7, 0], baseY: 5 });
    view.detailView();
    return view;
  };
  const still = open(true), shot = still.camera.position.toArray().map(value => value.toFixed(3));
  still.arrive();
  still.update(0);
  assert.deepEqual(still.camera.position.toArray().map(value => value.toFixed(3)), shot);
  const flown = open(false);
  flown.arrive();
  flown.update(1000);
  assert.ok(flown.camera.position.y > 150);
  flown.update(2500);
  assert.ok(flown.camera.position.y > Number(shot[1]) + 10);
  flown.land();
  assert.ok(flown.camera.position.distanceTo(still.camera.position) < .01);
  for (const view of [still, flown]) view.dispose();
});
