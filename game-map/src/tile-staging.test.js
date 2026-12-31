// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { tileStaging } from './world-real/tile-staging.js';

const size = 960, idOf = (x, z) => Math.floor(x / size) + '_' + Math.floor(z / size);
const frame = { size, at: idOf, middle: id => id.split('_').map(n => (Number(n) + .5) * size), around: (x, z) => [{ id: idOf(x, z) }] };

/** 칸이 `count` 개인 지도. 연 조각은 `steps` 번 지으면 선다. 눈은 0_0 한가운데에 있다. */
function town(count, steps = 3, { shut = () => false, ...extra } = {}) {
  const limits = [], tiles = new Map(), slots = Array.from({ length: count }, () => ({ tile: undefined })), closed = [];
  const open = id => {
    const slot = slots.find(each => !each.tile);
    if (!slot) return false;
    const tile = { id, slot, offset: frame.middle(id), state: 'fetching', left: steps, planned: false };
    slot.tile = tile;
    tiles.set(id, tile);
    return true;
  };
  const close = tile => { closed.push(tile.id); tile.slot.tile = undefined; tiles.delete(tile.id); };
  const grow = (until, surely) => { limits.push([until, surely]); for (const tile of tiles.values()) if (tile.left && !--tile.left) Object.assign(tile, { state: 'built', planned: true, terrainAt: () => 0, buildingAt: () => 0 }); };
  const ground = { open, close, grow, renew(id) { if (tiles.get(id)?.state === 'failed') close(tiles.get(id)); }, requestTile() {}, arrive() {}, queuePieces() {}, busy: tile => tile.left > 0, far() {}, details() {}, plans() {}, ...extra };
  const staging = tileStaging({ index: { tiles: new Proxy({}, { get: () => ({}) }) }, frame, tiles, slots, eye: { x: size / 2, z: size / 2 }, reach: 440, fetching: 4, direct: false,
    gaze: { inView: () => true, through: () => work => work() }, closed: shut, ground });
  return { staging, tiles, open, closed, limits };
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

const middle = { x: size / 2, z: size / 2 };

test('가려진 첫 시야는 5ms씩 혼자 짓고, 조각이 다 서면 소품을 준비하기 전에 돌려준다', async t => {
  t.mock.method(performance, 'now', () => 1000);
  for (const over of ['veil', 'panel', undefined]) {
    const later = [], during = [], before = globalThis.requestAnimationFrame;
    const { staging, limits } = town(4, 3, { details() { later.push(staging.owning); }, plans() { later.push(staging.owning); } });
    globalThis.requestAnimationFrame = work => setImmediate(work);
    try { await staging.view({}, middle, async work => { during.push(staging.owning); return work(); }, () => {}, middle, soon(), () => over); }
    finally { globalThis.requestAnimationFrame = before; }
    assert.deepEqual(during, Array(3).fill(Boolean(over)), String(over));
    assert.deepEqual(limits, Array(3).fill([over ? 1005 : 1002, true]), '한 몫에 한 걸음은 반드시 나아간다');
    assert.deepEqual(later, [false, false]);
  }
});

test('첫 시야를 그만두거나 지도를 닫거나 막이 걷히면 다음 몫을 기다리지 않고 돌려준다', async () => {
  for (const how of ['abort', 'close', 'uncover']) {
    const until = new AbortController();
    let shut = false, over = 'panel', resume;
    const { staging } = town(4, 1e9, { shut: () => shut });
    const done = staging.view({}, middle, work => new Promise(resolve => { resume = () => resolve(work()); }), () => {}, middle, until.signal, () => over);
    await new Promise(setImmediate);
    assert.equal(staging.owning, true);
    if (how === 'abort') until.abort(); else if (how === 'close') shut = true; else over = undefined;
    assert.equal(staging.owning, false, how);
    over = 'veil';
    if (how === 'uncover') until.abort();
    resume();
    await assert.rejects(done);
    assert.equal(staging.owning, false);
  }
});

test('첫 시야를 짓다가 실패해도 돌려준다', async () => {
  const { staging } = town(4);
  await assert.rejects(staging.view({}, middle, async () => { throw new Error('짓지 못함'); }, () => {}, middle, soon(), () => 'veil'), /짓지 못함/);
  assert.equal(staging.owning, false);
});

test('화면 갱신은 첫 시야를 맡은 쪽이 있는 동안 조각을 짓지 않는다', async () => {
  const world = await readFile(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /grow\(until, surely\) \{\s+const more = staging\.owning \|\| grow\(until, surely\);/);
});
