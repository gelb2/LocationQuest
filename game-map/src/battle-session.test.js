// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import { hooks as mapHooks } from './battle/hooks.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Texture } from 'three';
import { ownEffects, prepareBattleSession, ownTileHooks } from './battle/lifetime.js';
import { modeHistory } from './mapped/mode-history.js';

test('진입 실패 때 생성한 순서의 역순으로 끝까지 정리하고 원인도 남긴다', async () => {
  const released = [], error = new Error('준비 실패');
  await assert.rejects(prepareBattleSession(async scope => {
    scope.defer(() => released.push('화면'));
    scope.defer(() => { throw new Error('작업자 종료 실패'); });
    scope.defer(() => released.push('입력'));
    throw error;
  }), failure => {
    assert.equal(failure.cause, error);
    assert.equal(failure.errors[1].errors[0].message, '작업자 종료 실패');
    return true;
  });
  assert.deepEqual(released, ['입력', '화면']);
});

test('준비 전 취소하면 만들지 않고 인수 직전 취소하면 생성분을 한 번만 돌려준다', async () => {
  const controller = new AbortController();
  let entries = 0, releases = 0;
  const build = async scope => {
    entries++;
    scope.defer(() => releases++);
    controller.abort();
    return { destroy: scope.close };
  };
  for (let i = 0; i < 2; i++) {
    await assert.rejects(prepareBattleSession(build, controller.signal), { name: 'AbortError' });
  }
  assert.equal(entries, 1);
  assert.equal(releases, 1);
});

test('일시 복귀에는 조각을 유지하고 전투 종료 때 한 곳이 실패해도 지도에 연결을 돌려준다', async () => {
  const tiles = new Map([[1, { id: 1 }], [2, { id: 2 }]]);
  const field = { tiles, ready: true }, released = [];
  const before = () => {};
  const hooks = { opened: before, closed: before, fallen: new Map([[1, 2]]), carried: new Map([['1|2', false]]), name: '첫', forget: mapHooks.forget, lostCars: new Map([[1, new Set([3])]]) };
  const session = await prepareBattleSession(async scope => {
    ownTileHooks(scope, hooks, field);
    hooks.opened = () => {};
    hooks.closed = tile => {
      released.push(tile.id);
      if (tile.id === 2) throw new Error('두 번째 조각');
    };
    return { destroy: scope.close };
  });
  assert.equal(field.ready, true);
  assert.equal(tiles.size, 2);
  assert.throws(session.destroy, AggregateError);
  session.destroy();
  assert.deepEqual(released, [2, 1]);
  assert.equal(tiles.size, 0);
  assert.equal(field.ready, false);
  assert.equal(hooks.fallen.size + hooks.carried.size, 0);
  assert.notEqual(hooks.name, '첫', '끝난 전투의 목록을 다음 전투가 쓰지 않는다');
  assert.equal(hooks.lostCars.size, 0);
  assert.equal(hooks.opened, before);
  assert.equal(hooks.closed, before);
});

test('다른 전투가 인수한 조각과 화면 콜백은 그대로 둔다', async () => {
  const field = { tiles: new Map(), ready: true };
  const hooks = { fallen: new Map(), carried: new Map() };
  const session = await prepareBattleSession(async scope => {
    ownTileHooks(scope, hooks, field);
    return { destroy: scope.close };
  });
  field.tiles = new Map([[3, {}]]);
  hooks.closed = assert.fail;
  session.destroy();
  assert.equal(field.ready, true);
  assert.equal(field.tiles.size, 1);
  assert.equal(hooks.closed, assert.fail);
});

test('전투 효과가 붙은 곳이 달라져도 공용 장면은 남기고 같은 자원을 한 번만 닫는다', async () => {
  const scene = new Group(), tile = new Group(), shared = new Mesh();
  scene.add(shared, tile);
  const map = new Texture(), noise = new Texture(), plane = new PlaneGeometry();
  const material = new MeshBasicMaterial({ map });
  const marks = Array.from({ length: 64 }, () => new Mesh(plane, material));
  const resources = [plane, material, map, noise, shared.geometry, shared.material];
  const counts = resources.map(() => 0);
  resources.forEach((object, index) => object.addEventListener('dispose', () => counts[index]++));
  const session = await prepareBattleSession(async scope => {
    ownEffects(scope, marks, [map, noise]);
    scene.add(marks[0]);
    tile.add(marks[1]);
    return { destroy: scope.close };
  });
  session.destroy();
  session.destroy();
  assert.deepEqual(counts, [1, 1, 1, 1, 0, 0]);
  assert.deepEqual(scene.children, [shared, tile]);
  assert.equal(tile.children.length, 0);
  assert.ok(marks.every(mark => !mark.parent));
});

test('하강 중 뒤로 가면 전환을 마친 뒤 비행을 한 번 시작한다', async () => {
  let switching = true;
  const calls = [];
  const visits = modeHistory(() => switching, address => { calls.push(address); }, assert.fail);
  await visits.visit('첫 화면');
  assert.equal(visits.pending, true);
  assert.deepEqual(calls, []);
  switching = false;
  await Promise.all([visits.resume(), visits.resume()]);
  assert.deepEqual(calls, ['첫 화면']);
  assert.equal(visits.pending, false);
  assert.equal(visits.restoring, false);
});

test('전환이 끝났다는 신호는 적용할 주소가 남지 않은 때에만 한 번 온다', async () => {
  let switching = true;
  const calls = [];
  const visits = modeHistory(() => switching, async address => { calls.push(address); await visits.resume(); }, assert.fail, () => calls.push('끝'));
  await visits.resume();
  await visits.visit('탐색');
  assert.deepEqual(calls, [], '전환 중에는 부르지 않는다');
  switching = false;
  await visits.resume();
  assert.deepEqual(calls, ['탐색', '끝']);
  await visits.resume();
  assert.deepEqual(calls, ['탐색', '끝', '끝']);
});

test('전환 중 여러 번 이동하면 마지막 주소를 열고 초기화 실패 뒤에도 다음 이동을 받는다', async () => {
  const calls = [], errors = [];
  const visits = modeHistory(() => false, async address => {
    calls.push(address);
    if (address === '첫 화면') {
      await visits.visit('탐색');
      await visits.visit('전투');
      throw new Error('진입 중 취소');
    }
  }, error => errors.push(error.message));
  await visits.visit('첫 화면');
  assert.deepEqual(calls, ['첫 화면', '전투']);
  assert.deepEqual(errors, ['진입 중 취소']);
  await visits.visit('2D');
  assert.deepEqual(calls, ['첫 화면', '전투', '2D']);
});

test('전투는 복구할 자리와 나가는 순간에 호위전차를 적어 이어받고, 웨이브는 새 작전에서만 되돌린다', () => {
  const battle = readFileSync(new URL('./battle/index.js', import.meta.url), 'utf8');
  assert.match(battle, /get recoveryStart\(\) \{[^}]*escort: escortLeft \?\? squad\?\.checkpoint\(\)/);
  assert.match(battle, /escortLeft = start\?\.escort/);
  assert.match(battle, /if \(!operation\?\.fresh \|\| recovery\) squad\?\.restore\(escortLeft\);\s+escortLeft = undefined;/);
  assert.match(battle, /escortLeft \?\?= squad\?\.checkpoint\(\);\s+squad\?\.clear\(\);/, '탐색으로 나가거나 재출격하면 살아 있던 호위전차가 사라진다');
  assert.match(battle, /if \(operation\?\.fresh && !recovery\) field\.restartWaves\(\);/);
});
