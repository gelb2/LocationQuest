import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bridgeGrade, withBridges } from './mapped/bridge-grade.js';
import { clearDecks, dipRoads, liftDecks, passing } from '../tools/geography/lift-decks.mjs';
import { openEdges } from '../tools/geography/deck-open.mjs';
import { sections } from './mapped/viaducts.js';

const rect = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
/** 남북으로 놓인 다리와 그 밑을 동서로 지나는 간선도로. */
function town({ name = '시험대교', y = 14, ground = 10 } = {}) {
  const deck = { ring: rect(-8, -60, 8, 60), holes: [], box: [-8, -60, 8, 60], id: 'bridges/test', name, y, official: true, lasting: true, axis: [0, 1] };
  const tile = { id: '0_0', out: p => p, data: { elevation: { waterY: 0 } }, own: { drop: [], level: {}, ramps: [], dips: [] }, decks: [deck], roads: [{ line: [[-200, 0], [-100, 0], [0, 0], [100, 0], [200, 0]], half: 8.5 }] };
  return { deck, tile, height: () => ground, whole: new Map([[deck.id, { y }]]) };
}
const lifted = ({ tile, height, whole }, roofs = new Map(), banks) => liftDecks([tile], { height, lasting: deck => deck.lasting, whole, links: [], roofs, banks });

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

test('이어진 땅보다 한참 낮게 적힌 큰 다리는 그 땅에 맞추고, 상판까지 내려와 있던 고가를 함께 올린다', () => {
  const place = town({ y: 10, ground: 19 });
  // 남쪽 끝에서 상판 높이로 내려와 있던 고가. 먼 끝은 20m로 옆 고가에 이어진다.
  const rows = [[59, 1050], [80, 1300], [100, 1600], [140, 2000]].map(([z, y]) => [-400, z * 100, 400, z * 100, y]);
  place.tile.data.viaducts = { strips: [{ p: rows }] };
  const { report } = lifted(place, undefined, new Map([['bridges/test', 9]]));
  assert.equal(report[0][3], 19);
  assert.deepEqual(rows.map((row, i) => row[4] + place.tile.own.rise[0][i]), [1900, 1900, 1900, 2000]);
  assert.equal(lifted(town({ y: 16.5, ground: 19 }), undefined, new Map([['bridges/test', 2.5]])).report.length, 0);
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

test('올린 고가의 교각은 상판 바닥에 닿는다', async () => {
  const { sections, deckDepth } = await import('./mapped/viaducts.js');
  const { readFileSync } = await import('node:fs');
  const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
  const all = read('./world-real/bridges.json');
  let checked = 0, apart = 0;
  for (const [id, row] of Object.entries(all)) {
    if (!row.rise || !row.piers) continue;
    const made = read(`./world-real/viaducts/${id}.json`);
    const lifted = made.strips.map((strip, at) => row.rise[at] ? { ...strip, p: strip.p.map((line, i) => line.with(4, line[4] + row.rise[at][i])) } : strip);
    for (const [index, fix] of Object.entries(row.piers)) {
      if (!fix) continue; // 뺀 교각
      const [x, z, top] = fix;
      if (top - made.piers[index][2] < 100) continue;
      // 단면은 45m까지 벌어지므로 두 단면 사이의 높이를 이어 견준다.
      const fits = lifted.some(strip => sections(strip).map(({ l, r, y }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y - deckDepth[strip.kind]]).some((b, i, rows) => {
        const a = rows[Math.max(0, i - 1)], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x / 100 - a[0]) * dx + (z / 100 - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(a[0] + dx * t - x / 100, a[1] + dz * t - z / 100) < 25 && Math.abs(a[2] + (b[2] - a[2]) * t - top / 100) < 1.5;
      }));
      checked++;
      if (!fits) apart++;
    }
  }
  assert.ok(checked > 100, `${checked}`);
  assert.equal(apart, 0);
});

test('다리 밑을 가로지르는 차도에는 교각 줄을 옮겨 세운다', async () => {
  const { pierRows, crossedBy } = await import('./world-real/bridge-supports.js');
  const ring = [[0, 0], [100, 0], [100, 20], [0, 20], [0, 0]], deck = { ring, holes: [], widthM: 20, crossesWater: true, role: 'official_deck_outline' };
  const data = { mobility: { roads: [{ widthM: 8, role: 'primary', ring: [], centerlines: [[[30, -40], [30, 60]]] }] }, surface: { water: [] } };
  const crossed = crossedBy(data), at = rows => rows.flat().filter(point => crossed(point, [1, 0]));
  assert.ok(at(pierRows(deck, [], () => false)).length > 0);
  const rows = pierRows(deck, [], () => false, undefined, crossed);
  assert.equal(at(rows).length, 0);
  assert.equal(rows.length, 2);
});

test('상판의 높이를 바꾸면 그 상판에 끝을 붙였던 고가도 따라 오른다', async () => {
  const { pinStrips } = await import('../tools/geography/lift-decks.mjs');
  const { tile, deck, height } = town({ y: 20 });
  tile.made = [{ ring: deck.ring, holes: [], box: deck.box, y: 12 }];
  // 남쪽 끝이 옛 높이 12m에 붙어 있던 고가. 먼 끝은 24m다.
  const rows = [[50, 1200], [130, 1600], [260, 2400]].map(([z, y]) => [-400, z * 100, 400, z * 100, y]);
  tile.data.viaducts = { strips: [{ p: rows }] };
  assert.equal(pinStrips([tile], { height }), 1);
  const now = rows.map((row, i) => row[4] + tile.own.rise[0][i]);
  assert.equal(now[0], 2000);
  assert.ok(now[1] > 1600 && now[1] < 2400);
  assert.equal(now[2], 2400);
});

test('자리를 옮긴 고가 교각은 머리보 위치와 기둥 수를 함께 받고, 뺀 교각은 서지 않는다', async () => {
  const { withBridges } = await import('./mapped/bridge-grade.js');
  const data = { mobility: { bridges: [] }, viaducts: { strips: [], piers: [[0, 0, 900, 0, 2600], [3200, 0, 900, 0, 2600], [6400, 0, 900, 0, 1000]] } };
  withBridges(data, { piers: { 0: 0, 1: [3300, 100, 900, 0, 500, 1] } });
  assert.deepEqual(data.viaducts.piers, [[3300, 100, 900, 0, 2600, 500, 1], [6400, 0, 900, 0, 1000]]);
});

test('상판 끝 바로 앞에서 끊겨 적힌 차도도 끝 난간을 연다', async () => {
  const { openRails } = await import('./mapped/bridge-details.js');
  const ring = [[0, 0], [20, 0], [20, 8], [0, 8], [0, 0]], deck = { ring, holes: [], widthM: 8 };
  const runs = [{ start: [0, 0], end: [20, 0] }, { start: [20, 0], end: [20, 8] }, { start: [20, 8], end: [0, 8] }];
  const long = open => open.reduce((sum, { start, end }) => sum + Math.hypot(end[0] - start[0], end[1] - start[1]), 0);
  assert.ok(long(openRails(deck, runs, [{ line: [[40, 4], [21, 4]], half: 3.5 }])) < 42);
});

test('비스듬히 놓인 끝 난간은 다리를 따라 달리는 차도가 열고, 밑을 가로지르는 길은 옆 난간을 열지 않는다', async () => {
  const { openRails } = await import('./mapped/bridge-details.js');
  const ring = [[0, 0], [40, 0], [48, 10], [0, 10], [0, 0]], deck = { ring, holes: [], widthM: 10 };
  const side = { start: [0, 0], end: [40, 0], posts: [] }, skew = { start: [40, 0], end: [48, 10], posts: [] };
  const long = open => open.reduce((sum, { start, end }) => sum + Math.hypot(end[0] - start[0], end[1] - start[1]), 0);
  assert.ok(long(openRails(deck, [side, skew], [{ line: [[-20, 5], [70, 5]], half: 3.5 }])) < 50);
  assert.equal(long(openRails(deck, [side], [{ line: [[20, -30], [20, 40]], half: 3.5 }])), 40);
});

test('부풀어 상판을 뚫은 땅은 상판 밑으로 낮추고, 곁 차도가 꺼지는 자리는 덜 낮추거나 그대로 둔다', () => {
  const { deck, tile } = town({ y: 14 }), height = ([, z]) => 13 + 4 * Math.max(0, 1 - Math.abs(z) / 30);
  deck.water = true;
  const cleared = roads => clearDecks([tile], { height, roadsNear: () => roads });
  const [far] = cleared([]);
  assert.equal(far.kept, false);
  assert.ok(Math.abs(Math.min(...far.points.map(([, , y]) => y)) - 12.7) < .01);
  assert.ok(far.points.every(([, z]) => Math.abs(z) < 54), '이어진 길이 닿는 양 끝은 그대로다');
  assert.equal(cleared([[10, 0]])[0].kept, true);
  const [near] = cleared([[24, 24]]);
  assert.equal(near.kept, false);
  assert.ok(near.hurt <= .4);
  // 물을 건너지 않는 육교와 입체교차도 같다.
  deck.water = false;
  assert.deepEqual(cleared([]), [far]);
});

test('옮긴 고가 교각은 문형의 두 기둥 간격까지 넘긴다', () => {
  const data = { mobility: { bridges: [] }, viaducts: { strips: [], piers: [[0, 0, 900, 0, 1200], [100, 0, 900, 0, 1200], [200, 0, 900, 0, 1200]] } };
  withBridges(data, { piers: { 0: [10, 20, 950, 90, 30, 0, 1400], 1: 0 } });
  assert.deepEqual(data.viaducts.piers, [[10, 20, 950, 90, 1200, 30, 0, 1400], [200, 0, 900, 0, 1200]]);
});

const strip = y => ({ id: 'ramp', kind: 'viaduct', p: [[-400, 0, 400, 0, y, 0], [-400, 2000, 400, 2000, y + 100, 0]] });

test('open은 rise 뒤에 적용하고, 구간 양 끝에 보간한 단면을 넣는다. 구간 밖의 방호벽은 남는다', () => {
  const data = { mobility: { bridges: [], roads: [], bikePaths: [] }, street: { roadSurfaces: [] }, viaducts: { strips: [strip(1000)] } };
  withBridges(data, { rise: { 0: [200, 200] }, open: { 0: [[0, 500, 1500]] } });
  const rows = sections(data.viaducts.strips[0]);
  assert.deepEqual(rows.map(row => row.l[1]), [0, 5, 15, 20]);
  assert.deepEqual(rows.map(row => row.y), [12, 12.25, 12.75, 13]);
  assert.deepEqual(rows.map(row => row.l[0]), [-4, -4, -4, -4]);
  assert.deepEqual(rows.map(row => [row.left, row.right]), [[0, 0], [1, 0], [1, 0], [0, 0]]);
  // 가장자리가 선 구간은 두 단면이 모두 열려 있지 않은 구간이다.
  assert.deepEqual(rows.slice(1).map((b, i) => Boolean(rows[i].left && b.left)), [false, true, false]);
});

test('상판 안에서 높이가 0.35m 안으로 붙는 가장자리만 연다', () => {
  const deck = y => [{ ring: [[-30, -10], [30, -10], [30, 40], [-30, 40], [-30, -10]], holes: [], y, box: [-30, -10, 30, 40] }];
  assert.ok(openEdges(strip(1000), deck(10.5)).length === 2);
  assert.deepEqual(openEdges(strip(1000), deck(12)), []);
  assert.deepEqual(openEdges({ ...strip(1000), foot: true }, deck(10.5)), []);
});

test('성수대교 북단 램프의 두 토막은 열리고, 상판보다 0.35m 넘게 높은 곳의 방호벽은 남는다', () => {
  const made = JSON.parse(readFileSync(new URL('./world-real/viaducts/-8_2.json', import.meta.url))), row = JSON.parse(readFileSync(new URL('./world-real/bridges.json', import.meta.url)))['-8_2'];
  const data = { mobility: { bridges: [], roads: [], bikePaths: [] }, street: { roadSurfaces: [] }, viaducts: made };
  withBridges(data, { rise: row.rise, open: row.open });
  const left = (id, z) => {
    const rows = sections(data.viaducts.strips.find(item => String(item.id) === id)), mid = item => (item.l[1] + item.r[1]) / 2;
    const at = rows.slice(1).findIndex((b, i) => (mid(rows[i]) - z) * (mid(b) - z) <= 0);
    return Boolean(rows[at].left && rows[at + 1].left);
  };
  assert.ok(left('1029057349', -210));
  assert.ok(left('part/1091572952/0', -207));
  assert.ok(!left('1029057349', -230));
});

/** 남쪽 끝(z=50)이 땅 위 12m에 뜬 고가. 먼 끝은 24m다. */
function hanging(extra = {}) {
  const rows = [[50, 1200], [130, 1600], [260, 2400]].map(([z, y]) => [-400, z * 100, 400, z * 100, y]);
  const tile = { id: '0_0', out: p => p, data: { viaducts: { strips: [{ id: 'low', kind: 'viaduct', p: rows }] } }, own: {}, made: [], decks: [], roads: [], ...extra };
  const soft = new Map([['low', [{ at: [0, 50], top: 10.04 }]]]), refused = new Set();
  return { tile, rows, soft, refused, run: async (pins) => (await import('../tools/geography/lift-decks.mjs')).pinStrips([tile], { height: () => 10, soft, refused, pins }) };
}

test('둑 자리가 없는 고가 끝은 길 높이로 내리고, 따로 적은 높이가 있으면 그 값이 앞선다', async () => {
  const place = hanging();
  assert.equal(await place.run(), 1);
  assert.equal(place.rows[0][4] + place.tile.own.rise[0][0], 1004);
  assert.equal(place.refused.size, 0);
  const told = hanging();
  await told.run(new Map([['low', { at: [0, 50], top: 14 }]]));
  assert.equal(told.rows[0][4] + told.tile.own.rise[0][0], 1400);
});

test('끝을 내리면 상판에서 떨어지는 고가는 내리지 않는다', async () => {
  const deck = { ring: rect(-6, 40, 6, 52), holes: [], box: [-6, 40, 6, 52], y: 12, official: true };
  const place = hanging({ decks: [deck] });
  assert.equal(await place.run(), 0);
  assert.equal(place.refused.size, 1);
  assert.equal(place.tile.own.rise, undefined);
});

test('끝을 내리면 밑을 가로지르는 길의 틈이 4.5m 아래로 줄어드는 고가는 내리지 않는다', async () => {
  // z=140의 고가 밑면은 약 14.8m라 길(10m) 위 틈이 4.8m이고, 끝을 내리면 4.1m가 된다.
  const place = hanging({ roads: [{ line: [[-40, 140], [40, 140]], half: 4 }] });
  assert.equal(await place.run(), 0);
  assert.equal(place.refused.size, 1);
});

test('곁의 차도 때문에 비탈로 못 낮추는 묻힌 상판은 3m까지 외곽만 수직으로 파고, 외곽 밖의 땅은 그대로다', () => {
  const { tile, deck } = town({ y: 14 }), height = () => 16;
  const [cleared] = clearDecks([tile], { height, roadsNear: () => [[10, 0]] });
  assert.equal(cleared.kept, true);
  assert.equal(cleared.well.floor, deck.y - .3);
  assert.deepEqual([Math.min(...cleared.well.ring.map(p => p[1])), Math.max(...cleared.well.ring.map(p => p[1]))], [-54, 54]);
  assert.equal(clearDecks([tile], { height: () => 17.5, roadsNear: () => [[10, 0]] })[0].well, undefined);
  const cm = value => Math.round(value * 100), data = { mobility: { bridges: [], roads: [], bikePaths: [] }, street: { roadSurfaces: [] }, surface: { water: [] } };
  withBridges(data, { wells: [[cm(cleared.well.floor), ...cleared.well.ring.flatMap(([x, z]) => [cm(x), cm(z)])]] });
  const at = bridgeGrade(data).over(height);
  assert.equal(at(0, 0), 13.7);
  assert.equal(at(8.1, 0), 16);
  assert.equal(at(0, 54.1), 16);
});
