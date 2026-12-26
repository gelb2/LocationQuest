// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { raiseTiles, standingWatch } from './world-real/tile-standing.js';
import { exploreTiles } from './world-real/tile-view.js';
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
