// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import assert from 'node:assert/strict';
import test from 'node:test';
import { deckLines } from './battle/deck-line.js';
import { linksUnder } from './battle/deck-under.js';
import { packNetwork, reachFrom, roadNetwork } from './battle/road-net.js';
import { roadSpawns } from './battle/road-spawn.js';
import { roadTrail } from './battle/road-trail.js';
import { containsPoint } from './mapped/polygon-coverage.js';

const at = (x, z, y = 0) => ({ x, y, z });
// 이어지지 않은 두 길: 전차는 첫 길 끝에서 도로 자료에 없는 갈림길을 지나 둘째 길로 간다.
const split = () => roadNetwork(packNetwork({ nodes: [[0, 0], [100, 0], [100, 60], [200, 60]], links: [0, 1, 100, 2, 3, 100] }));
const drive = (trail, ...points) => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let k = 0; k <= n; k++) trail.mark(at(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), 0, false); } };
const chase = (net, trail, tank) => reachFrom(net, tank.x, tank.z, false, undefined, false, add => trail.seeds(net, tank, 1, 2, add));

test('도로 자료가 끊긴 갈림길에서도 전차가 지나온 길로 이어진다', () => {
  const net = split(), trail = roadTrail(), tank = at(200, 60);
  drive(trail, [0, 0], [100, 0], [100, 60], [200, 60]);
  assert.equal(reachFrom(net, 200, 60, false).cost[0], Infinity, '도로만으로는 갈 수 없다');
  const tree = chase(net, trail, tank);
  assert.ok(Math.abs(tree.cost[0] - 260) < 15, `첫 길의 끝까지 ${tree.cost[0]}m`);
  let node = 0; while (tree.back[node] >= 0) node = tree.back[node];
  const points = trail.follow(tree.via[node], tank, []);
  assert.ok(points.some(([x, z]) => x === 100 && z > 10 && z < 50), '끊긴 자리를 자취로 지난다');
  assert.deepEqual(points.at(-1), [200, 60]);
});

test('전차 둘레에 다닐 길이 없어도 지나온 길로 이어지고, 물이나 재투입 앞의 길은 쓰지 않는다', () => {
  const net = split(), tank = at(1500, 1500), trail = roadTrail();
  drive(trail, [0, 0], [100, 0], [900, 900], [1500, 1500]);
  assert.equal(net.entry(tank.x, tank.z), undefined);
  assert.equal(chase(net, trail, tank)?.cost[0], undefined, '96점보다 오래된 자취는 버린다');
  trail.clear(); drive(trail, [100, 0], [500, 300]);
  assert.ok(chase(net, trail, at(500, 300)).cost[0] < 640);
  trail.mark(at(510, 300), 0, true);
  assert.equal(chase(net, trail, at(510, 300)), undefined, '물에 들면 따라올 수 없다');
  drive(trail, [100, 0], [140, 0]); trail.mark(at(900, 0), 0, false);
  assert.equal(trail.near(at(120, 0)), -1, '멀리 옮겨지면 새로 시작한다');
});

const bent = [[0, 0], [300, 40], [600, 200], [800, 420], [780, 440], [585, 225], [290, 70], [-5, 30], [0, 0]];
test('차도 선이 없는 상판에 가운데 선을 만들고, 조각에서 잘린 상판과 굽은 상판도 끝까지 잇는다', () => {
  const inside = (x, z) => containsPoint({ ring: bent, holes: [] }, [x, z]), blocked = (x, z) => !inside(x, z);
  const deck = { id: 'bridges/1:0', ring: bent, holes: [], widthM: 28 }, [line] = deckLines([deck, { ...deck, id: 'bridges/1:1' }], [], blocked);
  const [points] = line.centerlines;
  assert.ok(points.length > 2 && points.every(([x, z]) => inside(x, z)));
  assert.ok(Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) > 850);
  assert.deepEqual(deckLines([deck], [{ widthM: 12, centerlines: [points] }], blocked), [], '차도 선이 있는 상판에는 더하지 않는다');
  // 앞쪽만 차도가 덮은 상판은 나머지가 비어 있으므로 끝까지 잇는다. 가양대교는 길이의 절반이 덮여 길 없는 상판으로 남았다.
  const half = points.slice(0, Math.ceil(points.length * .7));
  assert.equal(deckLines([deck], [{ widthM: 12, centerlines: [half] }], blocked).length, 1);
});

test('물을 건너는 상판 위의 자리는 상판 높이로, 다리 밑 길의 자리는 땅 높이로 나온다', () => {
  const nodes = [[-50, 0], [50, 0], [-40, -30], [-40, 30]], links = [0, 1, 100, 2, 3, 60], above = new Float64Array(2).fill(NaN);
  const ring = [[-50, -8], [50, -8], [50, 8], [-50, 8], [-50, -8]];
  const under = linksUnder(nodes, links, [{ ring, holes: [], deckY: 16.6 }], x => Math.abs(x) < 20, above);
  assert.deepEqual([[...above], [...under]], [[16.6, NaN], [0, 1]]);
  const { spots } = roadSpawns(nodes, links, above), heights = Array.from({ length: spots.length / 5 }, (_, i) => spots[i * 5 + 2]);
  assert.ok(heights.slice(0, 7).every(y => y === 16.6) && heights.slice(7).every(Number.isNaN));
});

test('나란한 두 상판의 가운데 선은 그 사이 틈이 아니라 각자의 상판 위에 놓인다', () => {
  const box = (w, e) => [[w, 0], [e, 0], [e, 400], [w, 400], [w, 0]];
  const decks = [{ id: 'bridges/1:0', ring: box(0, 14), holes: [], widthM: 14 }, { id: 'bridges/2:0', ring: box(15, 29), holes: [], widthM: 14 }];
  const middles = deckLines(decks, [], () => false).map(({ centerlines: [line] }) => line);
  assert.equal(middles.length, 2);
  for (const [i, line] of middles.entries()) assert.ok(line.every(([x]) => Math.abs(x - (i ? 22 : 7)) <= 2), JSON.stringify(line));
});
