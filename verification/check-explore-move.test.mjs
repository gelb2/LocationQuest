import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { watchMove } from './check-explore-move.mjs';

test('새 동네의 첫 화면을 그린 뒤 가까운 조각 준비를 판정한다', () => {
  const last = [0, 0], scene = {};
  const oldTarget = [0, 0, 0], newTarget = [1000, 0, 0];
  const place = { textContent: '이전 동네' }, overlay = { hidden: false, querySelector: () => ({}) };
  const location = { search: '?region=old' };
  const render = () => 'drawn', film = { render };
  const canvas = { isConnected: true, checkVisibility: () => true };
  const handlers = new Map();
  let target = oldTarget, coverChanged, now = 0;
  const window = {
    __battle: { world: { scene, film }, renderer: { domElement: canvas } },
    __scene: scene,
    __view: () => ({ target }),
    addEventListener: (type, fn) => handlers.set(type, fn),
  };
  const document = { hidden: false, getElementById: () => overlay, querySelector: () => place };
  class Option {
    closest() { return { textContent: '홍대' }; }
  }
  class MutationObserver {
    constructor(fn) { coverChanged = fn; }
    observe() {}
    disconnect() {}
  }
  runInNewContext('(' + watchMove.toString() + ')', {
    window, document, location, Element: Option, MutationObserver, AbortController, URLSearchParams,
    performance: { timeOrigin: 0, now: () => ++now },
  })({ id: 'hongdae', title: '홍대' });
  handlers.get('click')({ isTrusted: true, target: new Option() });

  location.search = '?region=hongdae';
  place.textContent = '홍대';
  target = newTarget;
  const move = window.__lqExploreMove;
  const clear = { name: '홍대', target: [1000, 0], tiles: 8, built: 8, boxes: 0, hidden: 0 };
  coverChanged();
  film.render(scene, null, 1, null, null);
  assert.equal(move.ready(clear, last), false);

  overlay.hidden = true;
  coverChanged();
  film.render(scene, null, 0, null, null);
  film.render(scene, null, 1, null, {});
  assert.equal(move.timing.firstUncoveredDrawMs, null);
  assert.equal(move.ready(clear, last), false);

  assert.equal(film.render(scene, null, 1, null, null), 'drawn');
  assert.ok(move.timing.firstUncoveredDrawMs > move.timing.coverGoneMs);
  assert.equal(move.ready({ ...clear, boxes: 39 }, last), false);
  assert.equal(move.ready(clear, last), true);
  assert.equal(film.render, render);
  move.finish();
});
