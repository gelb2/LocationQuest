// 정본: [2D 지도와 핀](../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import assert from 'node:assert/strict';
import test from 'node:test';
import { watchArea } from './explore/places/area.js';
import { tileFrame } from './mapped/tile-index.js';
import { pixelCamera } from './pixel-real/camera.js';

const names = { names: ['', '남산', '경안동'], cells: 1, tiles: { '0_0': '1', '10_0': '2' } };
const grid = { size: 960, west: 0, north: 0 };
const frame = () => tileFrame({ grid, tiles: {}, regions: { home: [480, -480] } }, 'home');
const far = { point: [9600, 0] };

function setup(t, areas = Promise.resolve(names)) {
  const controller = new AbortController(), seen = [];
  t.after(() => controller.abort());
  const camera = pixelCamera({ width: 423, height: 196 }, [-20000, -20000, 20000, 20000], () => 0, [-100, -100, 100, 100]);
  watchArea({ areas, frame, looking: camera.looking, onJump: camera.onJump, showing: () => true, outside: '밖', tell: name => seen.push(name), signal: controller.signal });
  return { camera, seen, controller };
}

test('장소 선택과 시점 복귀는 다음 그림 전에 동네를 바꾸고, 끌기와 확대는 추가 조회를 하지 않는다', async t => {
  const { camera, seen } = setup(t);
  await Promise.resolve();
  camera.focus(far);
  await Promise.resolve();
  camera.reset();
  await Promise.resolve();
  assert.deepEqual(seen, ['남산', '경안동', '남산']);
  for (let i = 0; i < 50; i++) camera.pan(-15, 0);
  camera.zoom(1.5, [10, 20]);
  await Promise.resolve();
  assert.equal(seen.length, 3);
});

test('구역 이동과 복원이 겹치면 최종 중심을 쓰고 닫은 지도의 알림은 무시한다', async t => {
  const { camera, seen, controller } = setup(t);
  await Promise.resolve();
  camera.moveTo(far.point, true);
  await Promise.resolve();
  camera.focus(far);
  camera.restore({ target: [0, 0, 0], zoom: 2 });
  await Promise.resolve();
  assert.deepEqual(seen, ['남산', '경안동', '남산']);
  camera.reset();
  controller.abort();
  await Promise.resolve();
  assert.equal(seen.length, 3);
});

test('동네 자료보다 먼저 장소를 골라도 자료가 오면 지금 보는 곳을 표시한다', async t => {
  let answer;
  const { camera, seen } = setup(t, new Promise(resolve => { answer = resolve; }));
  camera.focus(far);
  await Promise.resolve();
  assert.deepEqual(seen, []);
  answer(names);
  await Promise.resolve();
  assert.deepEqual(seen, ['경안동']);
});
