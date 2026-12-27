// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 크기를 바꾸면 캔버스가 비고, 불투명한 캔버스는 검게 보인다. 화면의 크기가 바뀌면 다음 그림을 그리기 직전에 캔버스의 크기를 바꾸는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pictureGate } from './world-real/map/gate.js';
import { mapFrames } from './world-real/map/frames.js';
import { mapPicture } from './world-real/map/picture.js';

function open({ flying = false } = {}) {
  const said = [], stage = { clientWidth: 1280, clientHeight: 720 }, quiet = new Proxy({}, { get: () => () => {} });
  Object.assign(globalThis, { devicePixelRatio: 1, screen: { width: 1280, height: 720 }, matchMedia: () => ({ matches: false }) });
  let size = [1280, 720];
  const renderer = { getSize: out => out.set(...size), setPixelRatio() {}, setSize(...at) { size = at.slice(0, 2); said.push('크기'); } };
  const film = { resize() {}, render: () => said.push('그림'), picture: {} }, gate = pictureGate();
  const world = { film, scene: {}, update: () => false, beforePicture() {}, lower() {}, grow: () => false };
  const flight = { now: flying, resize() {}, frame: () => said.push('비행 그림') };
  const cameras = { camera: {}, target: {}, resize() {}, update() {} }, marks = { route: quiet, beacon: quiet, pins: quiet, settle() {} };
  const picture = mapPicture({ renderer, world, stage, cameras, flight, hover: { resize() {} }, gate, mode: () => undefined, boards: quiet, sample: quiet, places: {}, reduced: false, still: false });
  const frames = mapFrames({ world, cameras, flight, hover: {}, warm: {}, gate, light: {}, picture, marks, mode: () => undefined, reduced: false });
  picture.resize();
  said.length = 0;
  return { said, stage, picture, gate, frame: frames.frame };
}

for (const [name, options, drawn] of [['탐색', {}, '그림'], ['비행', { flying: true }, '비행 그림']]) test(`${name}에서 화면의 크기가 바뀌면 그리기 직전에 캔버스의 크기를 바꾼다`, () => {
  const { said, stage, picture, frame } = open(options);
  frame(16);
  assert.deepEqual(said, [drawn]);
  [stage.clientWidth, stage.clientHeight] = [900, 600];
  picture.sized();
  assert.deepEqual(said, [drawn], '알림에서 바로 바꾸면 비운 캔버스가 한 장 나간다');
  frame(32);
  assert.deepEqual(said, [drawn, '크기', drawn]);
  frame(48);
  assert.deepEqual(said, [drawn, '크기', drawn, drawn]);
});

test('작전 화면이 걷혀도 로딩 막이 남아 있으면 지도를 그리지 않는다', () => {
  const { said, gate, frame } = open();
  gate.veil(true, 'panel'); gate.veil(true);
  assert.equal(gate.veil(false, 'panel'), 0);
  frame(16);
  assert.deepEqual([said, gate.veiled], [[], true]);
  gate.veil(false);
  frame(32);
  assert.deepEqual([said, gate.veiled], [['그림'], false]);
});
