// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 공중 적은 계속 나오는데 지상 적만 끊길 수 있는 경로를 하나씩 확인한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { waveQueue } from './battle/course-waves.js';
import { roadSpawns } from './battle/road-spawn.js';
import { packNetwork } from './battle/road-net.js';

const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, camera = {}, tankRoot = {position: {x: 0, y: 0, z: 0}};
  export const foeOf = () => undefined, seesFoe = () => true;
  export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } }, enemies = [], crushedWrecks = [], enemyGroup = {};
  export const fleet = Object.fromEntries(['heavy','light','air','jet'].map(id => [id,[{id,country:id}]]));
  export function addEnemyInstance({kind, spec, x, y, z}) {
    const e = {kind, spec, alive: true, maxHp: 1, root: {visible: true, position: {x, y, z}}};
    enemies.push(e);
    return e;
  }
  export const planFighterJetSortie = () => ({x: 0, y: 60, z: 900});
  export const spawnFighterJetSortie = (_, {spec, site}) => addEnemyInstance({kind: 'jet', spec, ...site});
  export const spawnSprite = () => {};
`);
const { field, enemies, camera, tankRoot } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    if (/\/battle\/roads(\.js|\/)/.test(context.parentURL) && (id.includes('game-mode/src/') || id.endsWith('/scene.js')))
      return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireRoads } = await import('./battle/roads.js').finally(() => hook.deregister());

/** 전차 둘레 150m 에 네 갈래 길이 있는 도로망. */
function around(x) {
  const nodes = [[x, 0], [x, 200], [x, -200], [x + 200, 0], [x - 200, 0]], links = [0, 1, 200, 0, 2, 200, 0, 3, 200, 0, 4, 200];
  return packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
}

function stage(t, { answers = () => true, road = around, houses = [], decks = [] } = {}) {
  globalThis.document = { body: { hasAttribute: () => false } };
  t.after(() => { delete globalThis.document; enemies.length = 0; });
  enemies.length = 0;
  Object.assign(camera, new THREE.PerspectiveCamera(55, 1, .5, 50));
  Object.assign(tankRoot.position, { x: 0, y: 0, z: 0 });
  const tile = x => ({ id: x, offset: [x, 0], houses, decks, data: { mobility: { roads: [], bridges: [] }, surface: { water: [] } } });
  Object.assign(field, {
    seed: 2, clock: 0, tick: 0, stats: { noSpawn: 0 }, tour: { fight: true }, tiles: new Map([[0, tile(0)], [1, tile(3000)]]),
    travelYaw: () => 0, driven: () => false, ready2: () => true, deckAt: () => undefined, unitAvailability: undefined,
    height: () => 0, land: () => 0, water: () => 0, cellOf: () => houses, near: () => [], gap: () => 0, onSpawn: () => {},
  });
  const counts = { requests: 0, opened: 0 };
  const open = () => {
    counts.opened++;
    return { postMessage({ id }) {
      if (!id || !answers(++counts.requests)) return;
      const net = road(tankRoot.position.x);
      this.onmessage({ data: { id, out: { heavy: net, light: net } } });
    } };
  };
  wireRoads({ frame: { half: 480 } }, open(), undefined, open);
  /** `seconds` 동안 전투의 걸음을 돌리고 나온 적을 센다. 나온 적은 2초마다 모두 격파한다. */
  counts.run = seconds => {
    const made = { ground: 0, air: 0 };
    for (let end = field.clock + seconds; field.clock < end;) {
      field.tick++; field.clock += .05;
      if (field.tick % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
      field.prepareSpawns();
      field.advanceWave(true);
      if (field.tick % 40) continue;
      for (const e of enemies) made[e.kind === 'heavy' || e.kind === 'light' ? 'ground' : 'air']++;
      enemies.length = 0;
    }
    return made;
  };
  return counts;
}
const drive = x => { tankRoot.position.x = x; field.closeRoads(); };

test('다리와 고가, 보행 육교가 섞인 조각에서도 적의 길을 끝까지 모은다', t => {
  // deck-foot.js 의 육교에는 `deck` 도 `strip` 도 없다.
  const ring = [[0, 0], [4, 0], [4, 4], [0, 0]], span = { state: 'intact', x: 2, z: 2, d: 6, ring, rows: [{ l: [0, 0], r: [0, 4], y: 7 }, { l: [4, 0], r: [4, 4], y: 7 }] };
  const game = stage(t, { decks: [{ foot: { id: 'walk/1' }, spans: [span] }, { deck: { id: 'bridges/1' }, spans: [span] }, { strip: { id: 'road/1' }, spans: [span] }] });
  assert.ok(game.run(30).ground > 0);
  assert.ok(game.requests > 0);
});

test('도로 작업 스레드가 한 번 답하지 않아도 새로 열어 지상 적을 다시 내보낸다', t => {
  const game = stage(t, { answers: request => request !== 2 });
  const first = game.run(30);
  assert.ok(first.ground > 0 && first.air > 0);
  drive(3000);
  const cut = game.run(44);
  assert.equal(cut.ground, 0, '옛 도로망에서 멀어진 동안');
  assert.ok(cut.air > 0, '공중 적은 길을 쓰지 않는다');
  const after = game.run(90);
  assert.ok(after.ground > 0, '지상 적이 다시 나오지 않음');
  assert.deepEqual([game.opened, field.stats.roadRestarts], [2, 1]);
});

test('답이 제때 오는 동안에는 작업 스레드를 새로 열지 않는다', t => {
  const game = stage(t);
  game.run(200);
  drive(3000);
  assert.ok(game.run(100).ground > 0);
  assert.equal(game.opened, 1);
  assert.equal(field.stats.roadRestarts, undefined);
});

test('빈 도로망을 받으면 지상 적만 끊기고, 다음에 길을 이으면 다시 나온다', t => {
  let empty = true;
  const game = stage(t, { road: x => empty ? packNetwork({ nodes: [], links: [], spawns: roadSpawns([], []) }) : around(x) });
  const cut = game.run(60);
  assert.ok(cut.ground === 0 && cut.air > 0);
  empty = false;
  field.closeRoads();
  assert.ok(game.run(60).ground > 0);
});

test('전차가 고가 위에 있는 동안만 땅의 지상 적이 끊긴다', t => {
  const game = stage(t);
  field.deckAt = () => ({ topAt: () => 0 });
  const above = game.run(60);
  assert.ok(above.ground === 0 && above.air > 0);
  field.deckAt = () => undefined;
  assert.ok(game.run(60).ground > 0);
});

test('부서진 건물은 지상 자리를 막지 않는다', t => {
  const ruin = { state: 'ruined', baseY: 0, h: 20 };
  assert.ok(stage(t, { houses: [ruin] }).run(60).ground > 0);
});

test('사본이 돌아오지 않거나 살아 남은 적이 쌓이면 공중 적의 다음 무리도 함께 멈춘다', t => {
  const game = stage(t);
  field.unitAvailability = spec => spec.id === 'heavy' || spec.id === 'light' ? 'pool' : undefined;
  const made = game.run(300);
  assert.equal(made.ground, 0);
  assert.ok(made.air <= 2, '첫 무리 뒤에는 공중 적도 나오지 않는다: ' + made.air);
  const queue = waveQueue(() => [['a'], ['b']]);
  queue.step(0, 0, () => true);
  queue.step(20, 0, () => true);
  assert.equal(queue.step(100, 4, () => true), false);
});
test('높은 다리 밑의 강물 위에는 나오지 않고, 물을 받치는 상판 위에는 나온다', t => {
  // 전차가 선 자리만 땅이고 둘레는 강이다. 상판은 한 층이고 높이만 다르다.
  const over = deckY => {
    const counts = stage(t), deck = { deckY };
    field.water = (x, z) => Math.hypot(x, z) > 60 ? 1 : 0;
    field.deckAt = (x, z, y = Infinity) => deckY <= y ? deck : undefined;
    field.height = (x, z, y = Infinity) => field.deckAt(x, z, y)?.deckY ?? 0;
    return counts.run(20).ground;
  };
  assert.equal(over(20), 0);
  assert.ok(over(1) > 0);
});
