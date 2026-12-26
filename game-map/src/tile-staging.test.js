// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tileStaging } from './world-real/tile-staging.js';

const size = 960, idOf = (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size);
const frame = { size, at: idOf, middle: id => id.split('_').map(n => (Number(n) + .5) * size), around: (x, z) => [{ id: idOf(x, z) }] };

/** 칸이 `count` 개인 지도. 연 조각은 `steps` 번 지으면 선다. 눈은 0_0 한가운데에 있다. */
function town(count, steps = 3) {
  const tiles = new Map(), slots = Array.from({ length: count }, () => ({ tile: undefined })), closed = [];
  const open = id => {
    const slot = slots.find(each => !each.tile);
    if (!slot) return false;
    const tile = { id, slot, offset: frame.middle(id), state: 'fetching', left: steps, planned: false };
    slot.tile = tile;
    tiles.set(id, tile);
    return true;
  };
  const close = tile => { closed.push(tile.id); tile.slot.tile = undefined; tiles.delete(tile.id); };
  const grow = () => { for (const tile of tiles.values()) if (tile.left && !--tile.left) Object.assign(tile, { state: 'built', planned: true, terrainAt: () => 0, buildingAt: () => 0 }); };
  const ground = { open, close, grow, renew(id) { if (tiles.get(id)?.state === 'failed') close(tiles.get(id)); }, requestTile() {}, arrive() {}, queuePieces() {}, busy: tile => tile.left > 0, far() {}, details() {}, plans() {} };
  const staging = tileStaging({ index: { tiles: new Proxy({}, { get: () => ({}) }) }, frame, tiles, slots, eye: { x: size / 2, z: size / 2 }, reach: 440, fetching: 4, direct: false,
    gaze: { inView: () => true, through: () => work => work() }, closed: () => false, ground });
  return { staging, tiles, open, closed };
}
const soon = () => AbortSignal.timeout(1500);

test('칸이 모두 가까운 조각으로 차 있어도 출발지 조각을 연다', async () => {
  const { staging, tiles, open, closed } = town(4);
  for (const id of ['0_0', '1_0', '0_1', '1_1']) open(id);
  await staging.stand([size * 5.5, size * 5.5], () => {}, soon());
  assert.ok(tiles.get('5_5').buildingAt);
  assert.deepEqual(closed, ['1_1'], '보는 자리에서 가장 먼 조각 하나만 내준다');
});

test('늦게 끝난 앞자리가 뒤 자리의 우선권을 지우지 않는다', async () => {
  const { staging } = town(4, 1e9);
  const until = new AbortController();
  const first = staging.stand([size * .5, size * .5], () => {}, until.signal), rest = new AbortController();
  const second = staging.stand([size * 5.5, size * 5.5], () => {}, rest.signal);
  until.abort();
  await assert.rejects(first);
  const kept = staging.at;
  rest.abort();
  await assert.rejects(second);
  assert.equal(kept, '5_5');
  assert.equal(staging.at, undefined);
});

test('탐색이 받기를 그만둔 조각이 남아 있어도 투입할 때 처음부터 다시 받는다', async () => {
  const { staging, tiles, open, closed } = town(4), at = { x: size / 2, z: size / 2 };
  open('0_0');
  Object.assign(tiles.get('0_0'), { state: 'failed', left: 0, retryDelay: 8000, retryAt: Infinity });
  const tile = await staging.view({}, at, async work => work(), () => {}, at, soon(), () => 'veil');
  assert.deepEqual(closed, ['0_0']);
  assert.equal(tile.state, 'built');
});

test('작전 화면이 지도를 덮으면 틈을 줄이고, 짓는 도중에 로딩 막을 덮으면 그때부터 쉬지 않고 짓는다', async t => {
  const { staging } = town(4, 1e9), waits = [], until = new AbortController();
  let covered;
  t.mock.method(globalThis, 'setTimeout', (work, ms) => { waits.push(ms); if (waits.length === 6) until.abort(); else if (waits.length === 2) covered = 'panel'; else if (waits.length === 4) covered = 'veil'; setImmediate(work); });
  await assert.rejects(staging.stand([size * 5.5, size * 5.5], () => {}, until.signal, () => covered));
  assert.deepEqual(waits, [45, 45, 8, 8, 1, 1]);
});

test('막이 덮인 동안에는 둘레의 조각도 화면 갱신을 기다리지 않고 짓는다', async () => {
  const { staging } = town(4, 6), at = { x: size / 2, z: size / 2 }, before = globalThis.requestAnimationFrame;
  let frames = 0, turns = 0;
  globalThis.requestAnimationFrame = work => { frames++; setImmediate(work); };
  try { await staging.view({}, at, async work => { turns++; return work(); }, () => {}, at, soon(), () => turns > 3 ? 'veil' : undefined); }
  finally { globalThis.requestAnimationFrame = before; }
  assert.deepEqual([turns, frames], [6, 3], '막을 덮은 뒤에는 화면 갱신을 기다리지 않는다');
});
