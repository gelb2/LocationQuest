import * as rule from './world-real/camera/explore-zoom.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { regionLight } from './lighting.js';
import { dayTimes } from './mapped/day-time.js';
import { mappedCamera } from './world-real/camera.js';
import { frameShot, lightShot } from './world-real/director.js';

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

test('looking over a river at dusk the sun stands 10° left of the look, and elsewhere at least 20°', () => {
  const river = { ...street, topAt: () => -Infinity, wet: (x, z) => z > 10 }, eye = [0, 7, 0], place = [0, 5, 60];
  const offAxis = sun => (Math.atan2(place[2] - eye[2], place[0] - eye[0]) - Math.atan2(sun.position[2], sun.position[0])) * 180 / Math.PI;
  assert.ok(Math.abs(offAxis(lightShot(river, 'dusk', eye, place).sun) - 10) < .01);
  for (const time of ['dawn', 'day']) assert.ok(offAxis(lightShot(river, time, eye, place).sun) >= 20, time);
  assert.ok(offAxis(lightShot({ ...river, wet: () => false }, 'dusk', eye, place).sun) >= 20);
});

test('the flight to a place starts above the neighbourhood and any touch ends it at the shot', () => {
  const open = reduced => {
    const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), style: {} });
    const view = mappedCamera(canvas, [-300, -300, 300, 300], { rule, narrow: false, reduced, ground: () => 5, changed() {}, shot: ({ x, y, z }) => ({ eye: frameShot(street, [x, y, z]), target: [x, y, z] }) });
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
