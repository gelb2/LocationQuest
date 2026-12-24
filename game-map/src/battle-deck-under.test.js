// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import test from 'node:test';
import assert from 'node:assert/strict';
import { linksUnder } from './battle/deck-under.js';
import { packNetwork, reachFrom, roadNetwork } from './battle/road-net.js';

// 동서로 놓인 다리(-60~60)가 물(-30~10)을 건넌다. 강변도로는 물 밖 x=20에서 다리 밑을 남북으로 지난다.
const deck = { ring: [[-60, -12], [60, -12], [60, 12], [-60, 12], [-60, -12]], holes: [], widthM: 24 };
const wet = x => x > -30 && x < 10;
const over = [[-200, 4], [-60, 4], [60, 4], [200, 4]], below = [[20, -300], [20, 300]];
const network = (nodes, pairs) => {
  const links = pairs.flatMap(([a, b]) => [a, b, Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1])]);
  const under = linksUnder(nodes, links, [deck], wet);
  return { under: Array.from(under), net: roadNetwork(packNetwork({ nodes, links, under })) };
};

test('다리 위에서는 밑의 강변도로가 더 가까워도 다리 길을 골라 양쪽 길이 모두 이어진다', () => {
  const { under, net } = network([...over, ...below], [[0, 1], [1, 2], [2, 3], [4, 5]]);
  assert.deepEqual(under, [0, 0, 0, 1]);
  // 전차는 다리 가장자리 가까이, 강변도로 바로 위에 있다.
  const at = [21, -4];
  assert.equal(net.entry(...at).a, 4);
  assert.deepEqual([net.entry(...at, false, false, true).a, net.entry(...at, false, false, true).b], [1, 2]);
  const lost = reachFrom(net, ...at, false), found = reachFrom(net, ...at, false, undefined, true);
  assert.deepEqual(Array.from(lost.cost, Number.isFinite), [false, false, false, false, true, true]);
  assert.deepEqual(Array.from(found.cost, Number.isFinite), [true, true, true, true, false, false]);
  // 다리 밑으로 달리는 차는 강변도로를 그대로 쓴다.
  assert.equal(net.entry(20, 0).a, 4);
});

test('다리 밑에서 길목으로 나뉜 강변도로도 함께 적고, 다리 길과 길목을 나눠 쓰는 네거리는 적지 않는다', () => {
  const split = network([...over, [20, -300], [20, -6], [20, 300]], [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6]]);
  assert.deepEqual(split.under, [0, 0, 0, 1, 1]);
  const corner = network([...over, [40, 4], [40, -200], [40, 200]], [[0, 1], [1, 4], [4, 2], [2, 3], [5, 4], [4, 6]]);
  assert.deepEqual(corner.under, [0, 0, 0, 0, 0, 0]);
});

test('다리 두 개가 엇갈리거나 물을 건너는 길이 없으면 적지 않는다', () => {
  const nodes = [...over, ...below], links = [0, 1, 140, 1, 2, 120, 2, 3, 140, 4, 5, 600];
  assert.deepEqual(Array.from(linksUnder(nodes, links, [deck], () => false)), [0, 0, 0, 0]);
  assert.deepEqual(Array.from(linksUnder(nodes, links, [deck], () => true)), [0, 0, 0, 0]);
});
