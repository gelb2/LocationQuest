import test from 'node:test';
import assert from 'node:assert/strict';
import { bridgeGrade, withBridges } from './mapped/bridge-grade.js';
import { dipRoads, liftDecks, passing } from '../tools/geography/lift-decks.mjs';

const rect = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
/** 남북으로 놓인 다리와 그 밑을 동서로 지나는 간선도로. */
function town({ name = '시험대교', y = 14, ground = 10 } = {}) {
  const deck = { ring: rect(-8, -60, 8, 60), holes: [], box: [-8, -60, 8, 60], id: 'bridges/test', name, y, official: true, lasting: true, axis: [0, 1] };
  const tile = { id: '0_0', out: p => p, data: { elevation: { waterY: 0 } }, own: { drop: [], level: {}, ramps: [], dips: [] }, decks: [deck], roads: [{ line: [[-200, 0], [-100, 0], [0, 0], [100, 0], [200, 0]], half: 8.5 }] };
  return { deck, tile, height: () => ground, whole: new Map([[deck.id, { y }]]) };
}
const lifted = ({ tile, height, whole }, roofs = new Map()) => liftDecks([tile], { height, lasting: deck => deck.lasting, whole, links: [], roofs });

test('밑으로 간선도로가 지나는 큰 다리는 전차가 지나갈 높이까지 오른다', () => {
  const place = town(), { report } = lifted(place);
  assert.equal(report.length, 1);
  assert.equal(report[0][1], 'bridges/test');
  assert.equal(report[0][3], 10 + passing);
});

test('철교와 위로 고가가 지나는 다리는 올리지 않고 밑의 도로를 낮춘다', () => {
  assert.equal(lifted(town({ name: '시험철교' })).report.length, 0);
  assert.equal(lifted(town(), new Map([['bridges/test', 7]])).report.length, 0);
  const { tile, height } = town({ name: '시험철교' }), [dip, ...rest] = dipRoads([tile], { height, lasting: deck => deck.lasting });
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(Math.min(...dip.points.map(([, , y]) => y)) - (14 - passing)) < .01);
  assert.equal(dip.points[0][2], 10);
  assert.equal(dip.points.at(-1)[2], 10);
  dip.points.slice(1).forEach(([x, z, y], i) => { const [px, pz, py] = dip.points[i]; assert.ok(Math.abs(y - py) / Math.hypot(x - px, z - pz) < .125); });
});

test('낮춘 도로는 땅을 내리기만 하고 30m 밖의 땅은 그대로 둔다', () => {
  const data = { mobility: { bridges: [], roads: [], bikePaths: [] }, street: { roadSurfaces: [] }, surface: { water: [] } };
  withBridges(data, { dips: [[850, -5000, 0, 400, 5000, 0, 400]] });
  const at = bridgeGrade(data).over(x => x > 40 ? 2 : 10);
  assert.ok(Math.abs(at(0, 0) - 4) < .01);
  assert.equal(at(0, 45), 10);
  assert.equal(at(45, 0), 2);
  const side = [9, 14, 19, 24, 29, 34].map(z => at(0, z));
  side.slice(1).forEach((y, i) => assert.ok(y >= side[i] && y - side[i] < 5 * .5));
});

test('올린 다리에 이어진 고가는 단면마다 적힌 만큼 오르고 원본은 그대로다', () => {
  const strip = { p: [[0, 0, 0, 0, 500], [0, 0, 0, 0, 600]] }, source = { strips: [strip] };
  const data = withBridges({ mobility: { bridges: [{ sourceId: 'a', deckY: 3 }] }, viaducts: source }, { level: { a: 9 }, rise: { 0: [250, 0] } });
  assert.deepEqual(data.viaducts.strips[0].p.map(row => row[4]), [750, 600]);
  assert.deepEqual(strip.p.map(row => row[4]), [500, 600]);
  assert.equal(data.mobility.bridges[0].deckY, 9);
});
