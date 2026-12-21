// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { flightSpare, roadDeadline, routeTiles, streamOrder } from './world-real/tile-stream.js';
import { hooks } from './battle/hooks.js';

const frame = { size: 960, at: (x, z) => Math.floor(x / 960) + '_' + Math.floor(z / 960) };
const tile = (id, x, visible = false) => ({ id, offset: [x, 0], group: { visible }, flightWarmed: true });

test('두 프레임 연속 여유가 없고 다음 길이 아직 준비 중이면 짧게 이어서 그린다', () => {
  assert.equal(roadDeadline(30, 25, 1, true), 25);
  assert.equal(roadDeadline(30, 25, 2, true), 31.25);
  assert.equal(roadDeadline(30, 25, 3, false), 25);
  assert.equal(roadDeadline(30, 34, 2, true), 34);
});

test('전투가 시작되면 준비 목록은 열어 둔 조각을 한 번만 넘긴다', () => {
  const queue = { ...hooks, tiles: new Map() };
  const first = tile('-19_5', 0), next = tile('-19_4', 960);
  queue.opened(first);
  queue.opened(next);
  queue.closed(next);
  assert.deepEqual(queue.takeTiles(), [first]);
  assert.equal(queue.tiles.size, 0);
  assert.deepEqual(queue.takeTiles(), []);
});

test('비행 중에 하강·진입·사용 중인 조각을 빼고 화면 밖의 먼 칸부터 돌려쓴다', () => {
  const target = { x: 0, z: 0 };
  const pick = entries => flightSpare(entries, target, 'landing', 'prepare', t => t.id === 'active');
  const used = [tile('landing', 5100), tile('prepare', 5300), tile('active', 6000)];
  assert.equal(pick(used), undefined);
  const next = tile('unseen', 2700);
  assert.equal(pick([...used, tile('near', 1100), tile('visible', 3100, true), next]), next);
});

test('이동 경로에서 직선의 중간 조각과 굽은 길 양쪽을 읽고 갔던 칸은 넘긴다', () => {
  const path = [[-100, 400], [50, 400], [50, 400], [50, 1100], [2300, 1100]];
  assert.deepEqual(routeTiles(frame, path, 0), ['-1_0', '0_0', '0_1']);
  assert.deepEqual(routeTiles(frame, path, 3), ['0_1', '1_1']);
  assert.deepEqual(routeTiles(frame, [[850, 0], [4100, 0]], 0), ['0_0', '1_0', '2_0']);
  assert.deepEqual(routeTiles(frame, undefined, 0), []);
});

test('다음 길의 지면과 건물이 먼 곳의 자료 처리 및 세부보다 먼저 선다', () => {
  const rank = (key, x, kind) => streamOrder(tile(key, x), kind, { x: 0, z: 0 }, null, '0_0', ['0_0', '1_0', '1_1']);
  assert.ok(rank('0_0', 0, 1) < rank('1_0', 960, 0));
  assert.ok(rank('1_0', 960, 1) < rank('-1_0', -950, 0));
  assert.ok(rank('1_0', 960, 1) < rank('0_0', 0, 2));
});
