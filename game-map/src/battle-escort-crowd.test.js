// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
// 좁은 상판에서 자리가 모두 찬 호위전차가 도로로 멀리 돌지 않고 기다리는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { marchGround } from '../../game-mode/src/escort/march/ground.js';
import { marchPosts } from '../../game-mode/src/escort/march/posts.js';
import { marchThink } from '../../game-mode/src/escort/march/think.js';

/** 폭 10m 상판이 남북으로 뻗고 그 밖은 10m 아래의 땅이다. `wall` 은 상판을 막은 건물의 z 다. */
function stand({ wall } = {}) {
  const deck = x => Math.abs(x) < 5, asked = [], house = { baseY: 0, h: 20, state: 'intact' };
  const field = {
    clock: 10, ford: { phase: 0 }, ready2: () => true, water: () => 0, deckAt: (x, z, y) => deck(x) && y > 9 ? { y: 10 } : undefined,
    height(x, z, y) { return field.deckAt(x, z, y) ? 10 : 0; },
    near(x, z, r, found) { found.length = 0; if (wall !== undefined) found.push(house); return found; }, gap: (b, x, z) => Math.abs(z - wall),
    roadTo: (...a) => { asked.push(a); return { points: [[0, 300], [80, 300], [0, 0]], metres: 400 }; }, lanePath: points => points,
  };
  const tank = { position: new Vector3(0, 10, 0) }, lead = { x: 0, z: 0 };
  const units = [[0, 16], [0, -16], [0, -25], [0, 29]].map(([x, z], id) => ({
    id, live: true, post: { x: 0, z: 1 }, root: { position: new Vector3(x, 10, z) }, guns: [], ford: { phase: 0 }, way: id < 3 ? 'post' : 'wait', goalX: x, goalZ: z,
    step: 0, thinkAt: 0, forceUntil: 0, roadAt: 0, roadX: 0, roadY: 0, roadZ: 0, road: null, reformAt: 0, reach: 16, aside: 0, gait: 1,
  }));
  const ground = marchGround(field, tank), posts = marchPosts({ field, tank, units, lead, ground });
  const think = marchThink({ field, tank, lead, ground, posts, trail: { chooseTrail: () => false, chooseAshore: () => false } });
  return { field, tank, units, think, asked };
}

const { configureEscortRoads } = await import('../../game-mode/src/escort/march/road-port.js');
const { crossing } = await import('./battle/navigation-graph.js');
configureEscortRoads({ crossing });

test('좁은 상판에서 앞자리가 찼으면 도로로 돌지 않고 기다린다', () => {
  const { units, think, asked } = stand(), last = units[3];
  think(last);
  assert.equal(last.way, 'wait');
  assert.equal(asked.length, 0);
});

test('도로로 돌던 기체도 우리 전차 앞까지 곧장 갈 수 있으면 멈춰 기다린다', () => {
  const { units, think } = stand(), last = units[3];
  Object.assign(last, { way: 'road', road: [[0, 60], [0, 300]], roadAt: 14, roadY: 10 });
  think(last);
  assert.equal(last.way, 'wait');
  assert.equal(last.road, null);
});

test('사이가 막혔거나 45m 넘게 떨어졌으면 도로를 찾는다', () => {
  const blocked = stand({ wall: 22 });
  blocked.think(blocked.units[3]);
  assert.equal(blocked.units[3].way, 'road');
  const far = stand();
  far.units[3].root.position.z = 60;
  far.think(far.units[3]);
  assert.equal(far.units[3].way, 'road');
});
