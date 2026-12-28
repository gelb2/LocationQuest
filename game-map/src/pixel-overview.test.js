// 정본: [2D 이동 중의 지도](../../design/RENDERING-STRATEGY-CANON.md#2d-이동-중의-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import { tileFrame } from './mapped/tile-index.js';
import { overview } from './pixel-real/overview.js';
import { drawCached } from './pixel-real/tiles.js';

const index = { regions: { home: [200000, 540000] }, grid: { size: 960, west: 210240, north: 551040 }, tiles: {} };
const land = () => ({ cities: [{ id: 'seoul', base: 's' }], index, frame: tileFrame(index, 'home'), region: 'home', ownerOf: () => 'seoul' });
const tick = () => new Promise(resolve => setImmediate(resolve));
function context() {
  const calls = [];
  return { calls, canvas: { width: 320, height: 200 }, save() {}, restore() {}, beginPath() {}, stroke() {}, rect() {}, clip() {},
    drawImage(...args) { calls.push(args); }, moveTo(...args) { calls.push(args); }, lineTo(...args) { calls.push(args); } };
}

test('먼 곳으로 옮기면 목적지 원경과 길이 같은 원점과 높이에서 만난다', async () => {
  let closed = 0;
  const image = { close() { closed++; } }, ctx = context();
  const preview = overview(land(), () => {}, async () => ({ image, west: 210240, north: 551040, span: 38400 }), async () => [[20, 10, 40, 20]]);
  await tick();
  preview.paint(ctx, { left: 5120, top: -5551, metres: 2, level: 100 }, false);
  assert.deepEqual(ctx.calls, [[image, 0, 0, 19200, 19200], [10, 5], [20, 10]]);
  preview.stop();
  assert.equal(closed, 1);
});

test('늦게 합친 도시는 한 번만 요청하고, 지도를 닫은 뒤 끝난 해독도 해제한다', async () => {
  let asked = 0, closed = 0, changes = 0;
  const city = land(), signals = [];
  const preview = overview(city, () => changes++, async (base, signal) => {
    signals.push(signal);
    asked++;
    return { image: { close() { closed++; } } };
  }, async () => { throw new Error('길을 열 수 없음'); });
  await tick();
  assert.equal(changes, 1);
  city.cities.push({ id: 'gwangju', base: 'g' });
  preview.join();
  preview.join();
  preview.stop();
  await tick();
  assert.ok(signals.every(signal => signal.aborted));
  assert.deepEqual([asked, closed, changes], [2, 2, 1]);
});

test('같은 자리와 빛의 지형만 확대한다. 더 가까운 배율을 위에 놓는다', () => {
  const make = (metres, col, dusk = false) => ({ metres, col, row: 0, dusk, canvas: metres });
  const ctx = context();
  drawCached(ctx, [make(1.2, -2), make(.8, -2), make(2.4, -1), make(1.2, 5), make(1.6, -1, true)], { left: -560, top: 10, metres: .8 }, false);
  assert.deepEqual(ctx.calls.map(row => row.map(n => Number(n.toFixed(6)))), [[2.4, -16, -10, 576, 576], [1.2, -16, -10, 288, 288]]);
});
