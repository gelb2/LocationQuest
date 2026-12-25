// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { floorJoins, groundUnder, land, lineFloors, tileFloors } from './mapped/way-floors.js';
import { walkingNetwork } from './mapped/walking-route.js';
import { leadOff, partFloors } from '../tools/lead-off.mjs';

// 동서로 놓인 상판(x -100~100, 높이 30). 서쪽 끝은 땅이 상판 높이까지 올라오고, 동쪽 끝 밖의 땅은 17이라 바닥이 끊긴다.
const ground = x => x < -80 ? 30 : x < -50 ? 30 - (x + 80) * 13 / 30 : 17;
const deck = { y: 30, floor: 30 }, soil = y => ({ y, floor: land });
const levels = (x, z) => Math.abs(x) > 100 || Math.abs(z) > 12 ? [soil(ground(x))] : 30 - ground(x) >= 3 ? [deck, soil(ground(x))] : [deck];
const road = (...line) => ({ widthM: 12, centerlines: [line] });
const reach = ({ nodes, edges }, from) => {
  const start = nodes.findIndex(([x, z]) => x === from[0] && z === from[1]), seen = new Set([start]);
  for (const a of seen) for (const b of edges[a].keys()) seen.add(b);
  return [...seen].map(i => nodes[i].join());
};

test('상판 끝에서 다리 밑 길로는 잇지 않고, 다리 밑 길은 상판 아래로 그대로 지나간다', () => {
  const roads = [road([-200, 0], [-100, 0], [95, 0]), road([90, -80], [90, -14]), road([90, -14], [90, 14], [90, 80])];
  const flat = walkingNetwork({ roads, bridges: [] }), net = walkingNetwork({ roads, bridges: [], levels });
  assert.ok(reach(flat, [-200, 0]).includes('90,80'), '높이를 보지 않으면 상판이 밑의 길과 이어진다');
  assert.ok(!reach(net, [-200, 0]).includes('90,80'));
  assert.deepEqual(reach(net, [-200, 0]).sort(), ['-100,0', '-200,0', '95,0']);
  assert.ok(reach(net, [90, -80]).includes('90,80'));
});

test('상판과 진입로 사이의 이음매는 건너고, 높이가 같은 갈래는 잇는다', () => {
  const ramp = (x, z) => x > 103 && x < 200 && Math.abs(z) < 12 ? [{ y: 30 - (x - 103) * .1, floor: 30 - (x - 103) * .1 }, soil(17)] : levels(x, z);
  const net = walkingNetwork({ roads: [road([-200, 0], [95, 0]), road([104, 0], [190, 0])], bridges: [], levels: ramp });
  assert.ok(reach(net, [-200, 0]).includes('190,0'));
  assert.equal(floorJoins(ramp, [95, 0], [104, 0], [30], [land]), false);
  // 상판 가운데로 들어오는 같은 높이의 길은 만난다.
  const side = walkingNetwork({ roads: [road([-200, 0], [95, 0]), road([20, 11], [20, 6])], bridges: [], levels });
  assert.ok(reach(side, [-200, 0]).includes('20,6'));
});

test('상판 둘레 안에서 끝나는 짧은 길은 이어지는 길의 바닥을 따른다', () => {
  const short = [[40, -8], [40, 8]];
  assert.equal(lineFloors(short, levels).unsure, true);
  const net = walkingNetwork({ roads: [road(...short), road([40, -80], [40, -8]), road([40, 8], [40, 80])], bridges: [], levels });
  assert.ok(reach(net, [40, -80]).includes('40,80'));
  assert.ok(net.floors.every(([floor]) => floor === land));
});

test('고가의 단면처럼 높이를 적은 점은 그 높이의 바닥에 놓인다', () => {
  assert.deepEqual(lineFloors([[0, 0, 30], [40, 0, 30]], levels).floors, [30, 30]);
  assert.deepEqual(lineFloors([[0, 0, 17], [40, 0, 17]], levels).floors, [land, land]);
});

test('조각의 바닥은 고가와 상판을 먼저 적고 땅을 맨 뒤에 둔다', () => {
  const ring = [[-50, -10], [50, -10], [50, 10], [-50, 10], [-50, -10]];
  const at = tileFloors({ mobility: { bridges: [{ ring, holes: [], deckY: 12 }] }, viaducts: undefined }, () => 2);
  assert.deepEqual(at(0, 0), [{ y: 12, floor: 12 }, soil(2)]);
  assert.deepEqual(at(0, 40), [soil(2)]);
});

test('나란한 두 상판 사이가 벌어져 있으면 옆으로 건너 잇지 않는다', () => {
  const twin = gap => (x, z) => Math.abs(z) <= 10 || z >= 10 + gap && z < 30 + gap ? [deck, soil(5)] : [soil(5)];
  assert.equal(floorJoins(twin(2), [0, 0], [0, 20], [30], [30]), true);
  assert.equal(floorJoins(twin(6), [0, 0], [0, 24], [30], [30]), false);
});

test('이음점을 함께 쓰는 찻길은 상판 끝에 턱이 있어도 이어진다', () => {
  // 상판 동쪽 끝(x=100) 밖의 땅은 13m 아래다. 같은 점에서 끝나고 시작하는 두 선은 한 길이다.
  const net = walkingNetwork({ roads: [road([-200, 0], [100, 0]), road([100, 0], [180, 0])], bridges: [], levels });
  assert.ok(reach(net, [-200, 0]).includes('180,0'));
});

test('상판이 바로 땅인 받침 자리와 그 옆의 낮은 땅은 잇지 않는다', () => {
  // 받침(x < -40)에서는 땅이 상판까지 올라와 있고, 바로 옆에서 10m 아래로 꺼진다.
  const cliff = (x, z) => Math.abs(z) > 12 ? [soil(x < -40 ? 30 : 20)] : x < -40 ? [deck] : [deck, soil(20)];
  assert.equal(floorJoins(cliff, [-44, 0], [-20, 0], [30], [land]), false);
  assert.equal(floorJoins(cliff, [-44, 0], [-20, 0], [30], [30]), true);
  assert.equal(floorJoins(cliff, [-60, -20], [-60, 0], [land], [30]), true);
});

test('작업 스레드는 상판에 얹힌 고가 끝을 상판의 길과 잇고, 상판 밑 길과는 잇지 않는다', async () => {
  let answer;
  globalThis.onmessage = null;
  globalThis.postMessage = message => { answer = message; };
  await import('./battle/roads-worker.js');
  const work = part => globalThis.onmessage({ data: part }), box = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
  const reached = (top, soilY, stripY, from = 8, lane = 0) => {
    const bridge = { id: 'bridges/1:0', ring: box(-200, -12, 200, 12), holes: [], deckY: top, widthM: 24 };
    const cells = groundUnder(bridge, () => soilY);
    let it = cells.next();
    while (!it.done) it = cells.next();
    work({ part: { roads: [road([-190, lane], [190, lane]), road([150, -90], [150, -16], [150, 16], [150, 90])], bridges: [bridge], grounds: [it.value], strips: [{ points: [[60, from, stripY], [60, 60, stripY]], widthM: 10, down: [true, true] }] } });
    work({ id: 1, widths: { heavy: 9 } });
    const { at, ends, count } = answer.out.heavy, nodes = Array.from({ length: count }, (_, i) => [at[i * 3], at[i * 3 + 1]]), edges = nodes.map(() => new Map());
    for (let i = 0; i < ends.length; i += 2) { edges[ends[i]].set(ends[i + 1], 1); edges[ends[i + 1]].set(ends[i], 1); }
    return reach({ nodes, edges }, [60, 60]);
  };
  assert.ok(reached(10, 9, 10).includes('-190,0'), '땅에 얹힌 상판에서는 고가 끝과 상판의 길이 같은 높이다');
  assert.ok(!reached(30, 5, 5).includes('-190,0'), '상판 밑에서 끝난 고가는 위의 상판과 이어지지 않는다');
  assert.ok(reached(30, 5, 30, 14.5, 8).includes('-190,8'), '상판 가장자리에서 2.5m 떨어진 고가 끝은 이어진다');
  assert.ok(!reached(30, 5, 30, 20, 8).includes('-190,8'), '사이가 8m 비면 높이가 같아도 잇지 않는다');
});

test('상판에서 내려선 땅이 가파른 둑으로 솟으면 잇지 않는다', () => {
  const bank = steep => x => x < 0 ? [{ y: 6, floor: 6 }, soil(1)] : [soil(5 + Math.max(0, x - 10) * steep)];
  assert.equal(floorJoins(bank(1), [-10, 0], [20, 0], [6], [land]), true);
  assert.equal(floorJoins(bank(3), [-10, 0], [20, 0], [6], [land]), false);
});

test('막다른 상판 끝은 바닥을 밟고 갈 수 있을 때만 가까운 길에 잇는다', () => {
  const made = drop => {
    const at = x => x <= 100 ? [deck, soil(17)] : [soil(30 - drop)];
    const net = walkingNetwork({ roads: [road([-200, 0], [100, 0]), road([130, -120], [130, 120])], bridges: [], levels: at });
    leadOff(net, [100, 0], at);
    return reach(net, [-200, 0]);
  };
  assert.ok(made(1.2).includes('130,120'));
  assert.ok(!made(6).includes('130,120'));
});

test('전차가 오르지 못하는 턱에서는 같은 찻길도 끊고, 상판과 그 밑의 길목을 나눈다', () => {
  // x 0에서 땅이 step 만큼 솟는 찻길.
  const over = step => { const at = x => [soil(x < 0 ? 5 : 5 + step)], net = walkingNetwork({ roads: [road([-60, 0], [-30, 0], [30, 0], [60, 0])], bridges: [], levels: at }); return [partFloors(net, at, 2).length, reach(net, [-60, 0]).includes('60,0')]; };
  assert.deepEqual(over(1.5), [0, true]);
  assert.deepEqual(over(3), [1, false]);
  // 상판(높이 12)의 길과 그 밑(높이 5)의 길이 한 길목에서 만난다. 나눈 뒤에는 서로 닿지 않는다.
  const both = () => [{ y: 12, floor: 12 }, soil(5)];
  const net = { nodes: [[-40, 0], [0, 0], [40, 0], [0, -40]], edges: [new Map([[1, 40]]), new Map([[0, 40], [2, 40], [3, 40]]), new Map([[1, 40]]), new Map([[1, 40]])], floors: [[12], [12, land], [12], [land]] };
  partFloors(net, both, 2);
  assert.equal(net.nodes.length, 5);
  assert.deepEqual(reach(net, [-40, 0]).sort(), ['-40,0', '0,0', '40,0']);
});
