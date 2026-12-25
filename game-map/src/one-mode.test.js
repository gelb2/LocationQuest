import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { preparationGuard, reopensFor, reopensFor2d } from './mapped/one-mode.js';
import { modeHistory } from './mapped/mode-history.js';

const state = { touch: true, next: true, tiled: true, broken: false, closed: false };

test('터치 기기는 3D 지도에서 전투와 탐색을 같은 페이지에서 오간다', () => {
  assert.equal(reopensFor(state), false);
  assert.equal(reopensFor({ ...state, next: false }), false);
  assert.equal(reopensFor({ ...state, touch: false }), false);
});

test('전투 준비 실패, 2D 지도, 준비 중에 닫힌 탭은 새 페이지로 연다', () => {
  assert.equal(reopensFor({ ...state, broken: true }), true);
  assert.equal(reopensFor({ ...state, touch: false, broken: true }), true);
  assert.equal(reopensFor({ ...state, tiled: false }), true);
  assert.equal(reopensFor({ ...state, closed: true }), true);
  assert.equal(reopensFor({ ...state, closed: true, next: false }), true);
  assert.equal(reopensFor({ ...state, touch: false, closed: true }), false);
  assert.equal(reopensFor({ ...state, touch: false, next: false, outdated: true }), true);
  assert.equal(reopensFor2d({ touch: true, battleReady: true }), true);
  assert.equal(reopensFor2d({ touch: true, battleReady: false }), false);
  assert.equal(reopensFor2d({ touch: false, battleReady: true }), false);
});

function tab() {
  const kept = new Map();
  return { kept, getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
}

test('준비를 마치거나 실패하거나 페이지를 떠나면 표시를 지우고, 닫힌 탭에만 남는다', async () => {
  const store = tab(), page = new EventTarget();
  const guard = preparationGuard(store, page);
  assert.equal(guard.closed, false);
  await guard.run(() => assert.equal(store.kept.size, 1));
  assert.equal(store.kept.size, 0);
  await assert.rejects(guard.run(() => { throw new Error('실패'); }), /실패/);
  assert.equal(store.kept.size, 0);
  guard.run(() => new Promise(() => {}));
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(store.kept.size, 0);
  guard.run(() => new Promise(() => {}));
  assert.equal(preparationGuard(store, page).closed, true);
  store.kept.clear();
  guard.run(() => new Promise(() => {}));
  guard.keep();
  page.dispatchEvent(new Event('pagehide'));
  assert.equal(preparationGuard(store, page).closed, true);
});

test('저장을 거부하는 브라우저에서도 전투를 준비한다', async () => {
  const refuse = () => { throw new Error('거부'); };
  const guard = preparationGuard({ getItem: refuse, setItem: refuse, removeItem: refuse }, new EventTarget());
  assert.equal(guard.closed, false);
  assert.equal(await guard.run(() => 1), 1);
  assert.equal(await preparationGuard(undefined, new EventTarget()).run(() => 2), 2);
});

test('전환 중에 누른 뒤로 가기는 전환이 끝난 뒤 마지막 주소 하나를 적용한다', async () => {
  let busy = true;
  const applied = [];
  const visits = modeHistory(() => busy, async address => applied.push(address), assert.fail);
  await visits.visit('battle=1');
  await visits.visit('explore');
  assert.equal(visits.pending, true);
  busy = false;
  await visits.resume();
  assert.deepEqual(applied, ['explore']);
});

test('같은 페이지 전환은 방문 기록을 남기고 전차는 한 번만 합친다', () => {
  const [explorer, change] = ['explorer', 'change-mode'].map(name => readFileSync(new URL(`./mapped/${name}.js`, import.meta.url), 'utf8'));
  assert.match(explorer, /battleReady: Boolean\(chrome\), battleSoon: first && together\.battle, flyover/);
  assert.match(change, /if \(!fromHistory && !visits\.pending\) history\.pushState\(operation \? \{ argosOperation: \{ \.\.\.operation, fresh: false \} \}/);
  const units = readFileSync(new URL('./battle/units.js', import.meta.url), 'utf8');
  assert.match(units, /export function fuseTank\(\) \{ return turning \?\?= fuseTankOnce\(\); \}/);
});
