// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { raiseTiles, standingWatch } from './world-real/tile-standing.js';
import { standTurn } from './mapped/opening/stand-turn.js';
import { wholeWait } from './mapped/whole-wait.js';
import { explorePreparation, exploreTiles, townTileRequests } from './world-real/tile-view.js';
import { streamRequests } from './world-real/tile-stream.js';
import { weaveQueue } from './world-real/tile-weave.js';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('보이는 조각이 모두 설 때까지 세고, 한 단계 나아갈 때마다 알린다', () => {
  const tiles = new Map([['0_0', { state: 'built', up: true }]]), count = standingWatch(tiles, tile => tile.up === true), ids = ['0_0', '1_0'];
  assert.deepEqual(count(ids), { left: 1, moved: true });
  assert.deepEqual(count(ids), { left: 1, moved: false });
  const next = { state: 'fetching', packedLayers: new Map(), tasks: [] };
  tiles.set('1_0', next);
  assert.equal(count(ids).moved, true);
  // 느린 통신에서는 파일 하나가 올 때마다 나아간 것이다.
  next.packedLayers.set('roads', 1);
  assert.equal(count(ids).moved, true);
  next.state = 'built'; next.tasks.push(1, 2);
  count(ids);
  next.tasks.pop();
  assert.deepEqual(count(ids), { left: 1, moved: true });
  next.up = true;
  assert.equal(count(ids).left, 0);
});

test('끝내 받지 못하거나 읽지 못한 조각은 기다리지 않고, 다시 받기 시작해도 막을 붙들지 않는다', () => {
  const lost = { state: 'failed', retryDelay: 500 }, bad = { state: 'built', broken: true }, tiles = new Map([['0_0', lost], ['1_0', bad]]);
  const count = standingWatch(tiles, () => false), ids = ['0_0', '1_0'];
  assert.equal(count(ids).left, 1, '다시 받는 동안은 기다린다');
  lost.retryDelay = 8000;
  assert.equal(count(ids).left, 0);
  lost.state = 'fetching';
  assert.equal(count(ids).left, 0);
});

test('남은 조각이 없을 때까지 돌고, 다 서 있으면 알리지 않고 바로 끝난다', async t => {
  const before = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = done => setTimeout(done, 0);
  t.after(() => { globalThis.requestAnimationFrame = before; });
  const run = (steps, stop = () => {}) => { let told = 0; return raiseTiles(async work => work(), () => steps.shift(), () => told++, stop).then(waited => [waited, told]); };
  assert.deepEqual(await run([{ left: 0, moved: true }]), [false, 0]);
  assert.deepEqual(await run([{ left: 2, moved: true }, { left: 2, moved: false }, { left: 1, moved: true }, { left: 0, moved: true }]), [true, 3]);
  let landed = false;
  const ground = new Promise(done => setTimeout(done, 5)).then(() => { landed = true; });
  assert.equal(await raiseTiles(async work => work(), () => ({ left: 0, moved: true }), () => {}, () => {}, ground), true, '조각이 다 서 있어도 먼 땅을 받았으면 기다린 것이다');
  assert.equal(landed, true);
  await assert.rejects(run([], () => { throw new DOMException('지도 준비 중단', 'AbortError'); }), { name: 'AbortError' });
});

test('다른 곳을 잇달아 골라 두 기다림이 겹쳐도 뒤의 조각이 끝까지 선다', async t => {
  const before = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = done => setTimeout(done, 0);
  t.after(() => { globalThis.requestAnimationFrame = before; });
  // 조각 하나는 묶음 넷이 모두 보여야 선 것이다. 막 뒤가 아니면 새 묶음은 셰이더를 엮을 때까지 숨고, 막이 덮은 동안에는 엮지 않는다.
  const run = release => {
    const hidden = new Set(), tiles = new Map();
    const weaving = weaveQueue(async () => {}, { hold: group => hidden.add(group), free: group => hidden.delete(group) });
    const hold = group => weaving.hold({ state: 'built' }, group), piece = () => { const mesh = { isMesh: true, material: {}, userData: {} }; return { traverse: each => each(mesh) }; };
    const cover = exploreTiles({ tiles, standing: tile => tile.parts.length === 4 && !tile.parts.some(part => hidden.has(part)), release: () => release && weaving.release(), closed: () => false });
    const wait = (id, signal, parts = []) => {
      tiles.set(id, { state: 'built', parts });
      return cover.wait(work => new Promise(done => setTimeout(() => done(work()), 0)), () => {
        if (parts.length < 4) { const part = piece(); parts.push(part); if (!cover.waiting) hold(part); }
        return [id];
      }, () => {}, signal);
    };
    return { cover, wait, hold, piece };
  };
  const limit = () => AbortSignal.timeout(1000);
  const { cover, wait } = run(false), first = new AbortController(), left = assert.rejects(wait('0_0', first.signal), { name: 'AbortError' });
  first.abort(new DOMException('다른 곳으로 옮김', 'AbortError'));
  const last = wait('1_0', limit());
  await left;
  assert.equal(cover.waiting, true, '앞의 기다림이 끝나도 막은 덮여 있다');
  assert.equal(await last, true);
  assert.equal(cover.waiting, false);
  // 막이 덮이기 전에 숨긴 묶음도 풀어야 끝난다.
  const early = run(true), part = early.piece();
  early.hold(part);
  assert.equal(await early.wait('0_0', limit(), [part]), true);
});

test('탐색을 처음 열 때와 2D에서 돌아올 때 모두 조각이 선 뒤에 막을 걷는다', () => {
  const opening = read('./mapped/opening/index.js');
  const back = opening.match(/async function unpark\([\s\S]*?\n  \}/)[0], open = opening.slice(opening.indexOf('async function open('));
  assert.match(opening, /standTurn\(\{[^\n]*whole: page\.whole/);
  assert.match(back, /await standing\.wait\([\s\S]*page\.returned\(/);
  assert.match(open, /page\.shown\([\s\S]*await page\.whole\([\s\S]*page\.uncover\(\)/);
  const explorer = read('./mapped/explorer.js');
  assert.doesNotMatch(explorer.match(/  function shown\([\s\S]*?\n  \}/)[0], /overlay\.hide\(\)/, '막은 조각이 선 뒤에 걷는다');
  assert.match(read('./world-real/map/whole-view.js'), /veil\(true\)[\s\S]*prepareExploreView[\s\S]*firstPicture[\s\S]*finally \{ if \(mine === turn\) veil\(false\)/);
  assert.match(read('./world-real/map/frames.js'), /else if \(!gate\.veiled\) cameras\.update\(now\)/, '도착하는 움직임은 막이 걷힌 뒤에 시작한다');
});

const townRows = [
  { id: '중심', away: 0 }, { id: '시야 밖 가까운 조각', away: 573 },
  { id: '첫 그림에 보이는 조각', away: 608 }, { id: '이미 연 조각', away: 680 },
  { id: '시야 밖 먼 조각', away: 690 }, { id: '범위 밖 조각', away: 701 },
];
const townFrame = { around: (x, z, reach) => townRows.filter(({ away }) => away <= reach), middle: id => [id, 0] };
const townTiles = (capacity, reserved, tiles = new Map()) => townTileRequests({
  frame: townFrame, target: { x: 0, z: 0 }, nearby: townFrame.around(0, 0, 574), tiles, capacity, reserved,
  inView: ({ offset: [id] }, bounds, immediate) => immediate && !id.startsWith('시야 밖'), pinned: tile => tile.warming,
});

test('동네 이동은 574m 안 조각을 요청하고, 700m 안에서 시야에 든 조각까지 기다린다', () => {
  const { want, waiting } = townTiles(11, []);
  assert.deepEqual(want, ['중심', '시야 밖 가까운 조각', '첫 그림에 보이는 조각', '이미 연 조각']);
  assert.deepEqual(waiting, ['중심', '첫 그림에 보이는 조각', '이미 연 조각']);
});

test('동네 이동의 슬롯이 차면 이미 연 시야 조각을 쓰고 받을 자리가 없는 조각은 기다리지 않는다', () => {
  const tiles = new Map([['이미 연 조각', { id: '이미 연 조각' }], ['준비 중', { id: '준비 중', warming: true }]]);
  const reserved = ['출발지'], { want, waiting } = townTiles(5, reserved, tiles);
  assert.deepEqual(want, ['중심', '시야 밖 가까운 조각', '이미 연 조각', '출발지', '준비 중']);
  assert.deepEqual(waiting, ['중심', '이미 연 조각']);
  assert.deepEqual(townTiles(2, reserved, tiles), { want: ['출발지', '준비 중'], waiting: [] });
});

test('같은 동네를 다시 고르면 574m 밖 조각도 처음 세운 세대를 다시 쓴다', () => {
  const tiles = new Map(), opened = [];
  function open(id) {
    const tile = { id, state: 'built' };
    tiles.set(id, tile);
    opened.push(id);
    return true;
  }
  for (let visit = 0; visit < 2; visit++) {
    const { want } = townTiles(11, [], tiles);
    streamRequests(tiles, want, 11, open);
  }
  assert.deepEqual(opened, ['중심', '시야 밖 가까운 조각', '첫 그림에 보이는 조각', '이미 연 조각']);
});

test('목록에서 고른 동네만 새 구도의 조각을 보호하고 취소한 차례는 첫 그림에 넘기지 않는다', async () => {
  const scheduled = [], seen = [], life = new AbortController();
  const preparation = explorePreparation({
    frame: townFrame, index: { tiles: Object.fromEntries(townRows.map(({ id }) => [id, true])) },
    inView: () => true, ground: () => undefined,
    wait: (_, read, progress, signal) => new Promise((done, fail) => scheduled.push({ read, done, fail, signal })),
    step(camera, target, town) {
      seen.push(town);
      return { townIds: town ? ['중심', '이미 연 조각'] : undefined, reach: 574 };
    },
  });
  const scene = { whole: (progress, signal, town) => preparation.prepare({}, { x: 0, z: 0 }, false, undefined, progress, signal, town) };
  const { whole } = wholeWait({ away: () => false, cover: () => {}, uncover() {} });
  const turns = standTurn({ at: () => ({ renderer: scene, controller: life }), whole, loading: () => null, load() {}, ended() {} });

  const ordinary = turns.wait();
  assert.deepEqual(scheduled[0].read(), ['중심', '시야 밖 가까운 조각']);
  scheduled[0].done(true);
  await ordinary;
  assert.equal(preparation.takeFirstTiles(), undefined);

  const left = turns.move(true);
  assert.deepEqual(scheduled[1].read(), ['중심', '이미 연 조각']);
  const latest = turns.move(true);
  assert.equal(scheduled[1].signal.aborted, true);
  assert.throws(scheduled[1].read, { name: 'AbortError' });
  scheduled[1].fail(scheduled[1].signal.reason);
  assert.deepEqual(scheduled[2].read(), ['중심', '이미 연 조각']);
  scheduled[2].done(true);
  await Promise.all([left, latest]);
  assert.deepEqual(preparation.takeFirstTiles(), ['중심', '이미 연 조각']);
  assert.equal(preparation.takeFirstTiles(), undefined);
  assert.deepEqual(seen, [undefined, true, true]);

  const stop = new AbortController(), after = scene.whole(undefined, stop.signal, true);
  scheduled[3].read();
  scheduled[3].done(true);
  await after;
  stop.abort();
  assert.equal(preparation.takeFirstTiles(), undefined);
});
