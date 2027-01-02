// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Group } from 'three';
import { jointStats, mergeStats, pierStats, stripStats } from '../tools/geography/viaduct-audit.mjs';
import { groundRoads, sections, undersides, withViaducts } from './mapped/viaducts.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { drain } from './world-real/steps.js';
import { viaductSteps } from './world-real/viaducts.js';

const folder = new URL('./world-real/viaducts/', import.meta.url);
const files = readdirSync(folder).map(name => JSON.parse(readFileSync(new URL(name, folder))));
const flat = made => ({ elevation: { waterY: 0 }, surface: { water: [] }, viaducts: made });
const mats = Object.fromEntries(['deck', 'bridge', 'span', 'spanMetal', 'laneWhite', 'laneYellow', 'darkMetal'].map(name => [name, {}]));

test('every deck keeps its height from section to section and climbs no steeper than 6%', () => {
  const ways = new Map();
  for (const { tile, strips } of files) {
    const [east, south] = tile.split('_').map(Number);
    for (const strip of strips) {
      const rows = sections(strip).map(({ l, r, y }) => ({ x: east * 960 + (l[0] + r[0]) / 2, z: south * 960 + (l[1] + r[1]) / 2, y }));
      let run = strip.from;
      rows.forEach((row, index) => {
        assert.ok([row.x, row.z, row.y].every(Number.isFinite), `${tile} ${strip.id}`);
        if (!index) return;
        const last = rows[index - 1], long = Math.hypot(row.x - last.x, row.z - last.z);
        run += long;
        // 넓은 상판 아래로 5cm 내린 자리와 1cm 반올림을 더한다.
        assert.ok(Math.abs(row.y - last.y) <= long * .06 + .07, `${tile} ${strip.id} ${strip.name}: ${long.toFixed(1)}m에 ${(row.y - last.y).toFixed(2)}m`);
      });
      const way = ways.get(strip.id) ?? [];
      way.push({ from: strip.from, first: rows[0], last: rows.at(-1), run });
      ways.set(strip.id, way);
    }
  }
  assert.ok(ways.size > 300);
  // 조각의 변에서 나뉜 상판은 같은 점, 같은 높이에서 만난다.
  for (const [id, parts] of ways) {
    parts.sort((a, b) => a.from - b.from);
    for (let index = 1; index < parts.length; index++) {
      const { last } = parts[index - 1], { first, from } = parts[index];
      if (Math.hypot(first.x - last.x, first.z - last.z) > 2 && from - parts[index - 1].run > 2) continue; // 조각이 없는 자리를 건너뛴 것
      assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < .03 && Math.abs(first.y - last.y) < .03, `${id} ${from}m`);
    }
  }
});

test('상판 끝을 이은 고가는 그 상판의 높이에서 시작하고, 같은 길의 나머지만 땅에 남는다', () => {
  // 용비교를 지나는 고산자로와 내곡교 북쪽 램프. 서울시 상판이 다리 길보다 일찍 끝난다.
  const at = (tile, id, end) => sections(files.find(file => file.tile === tile).strips.find(strip => strip.id === id)).at(end).y;
  const ways = new Set(files.flatMap(({ strips }) => strips.map(({ id }) => id)).filter(id => String(id).startsWith('part/')));
  assert.ok(ways.size > 40, String(ways.size));
  assert.ok(Math.max(at('-4_11', 'part/277552906/0', 0), at('-4_11', 'part/277552906/0', -1)) > 79.4);
  const trimmed = files.filter(file => file.trim);
  assert.ok(trimmed.length > 25, String(trimmed.length));
  for (const { tile, strips, trim } of trimmed) for (const [road, rests] of Object.entries(trim)) for (const { ring, holes, centerlines } of rests) {
    assert.deepEqual(ring[0], ring.at(-1), `${tile} ${road}`);
    assert.ok([...ring, ...holes.flat(), ...centerlines.flat()].flat().every(Number.isFinite));
    // 고가의 가운데 밑에는 같은 길이 남지 않는다.
    for (const strip of strips) if (String(strip.id).split('/')[1] === road.split('/')[2].split(':')[0]) for (const { l, r } of sections(strip).slice(1, -1)) assert.ok(!containsPoint({ ring, holes }, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]), `${tile} ${road}`);
  }
  const roads = [{ id: 'osm/way/1:0', sourceId: 'osm/way/1', role: 'primary' }, { id: 'osm/way/2:0', sourceId: 'osm/way/2' }, { id: 'osm/way/3:0', sourceId: 'osm/way/3' }];
  const rest = { ring: [[0, 0], [1, 0], [1, 1], [0, 0]], holes: [], centerlines: [] };
  assert.deepEqual(groundRoads(roads, { hide: [2], trim: { 'osm/way/1:0': [rest, rest] } }), [{ ...roads[0], ...rest }, { ...roads[0], ...rest }, roads[2]]);
  assert.equal(groundRoads(roads, undefined), roads);
});

test('the viaduct over the Jeongneungcheon stands on piers in the stream, not on the ground', () => {
  const made = files.find(file => file.tile === '-8_-3'), road = made.strips.filter(strip => strip.name === '내부순환로' && strip.kind === 'viaduct');
  assert.ok(road.length >= 2);
  for (const strip of road) for (const { y } of sections(strip)) assert.ok(y > 24 && y < 40, String(y));
  assert.ok(made.piers.length > 20);
  assert.ok(made.hide.includes(203491741));
  const under = undersides(made), [x, z] = [made.piers[0][0] / 100, made.piers[0][1] / 100];
  assert.ok(under(x, z) > 20);
  assert.equal(under(400, -400), undefined);
});

test('a tile with viaducts becomes one mesh a material, without a broken corner', () => {
  for (const tile of ['-8_-3', '-8_-2', '-12_-5']) {
    const made = files.find(file => file.tile === tile);
    if (!made) continue;
    const group = new Group();
    drain(viaductSteps(group, flat(made), () => 10, mats));
    assert.ok(group.children.length >= 3 && group.children.length <= 5);
    for (const mesh of group.children) assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite), mesh.name);
  }
  const none = new Group();
  drain(viaductSteps(none, { ...flat(), viaducts: undefined }, () => 0, mats));
  assert.equal(none.children.length, 0);
});

test('what a viaduct carries leaves the ground, with the lamps and trees it would run through', () => {
  const made = { hide: [7], footbridges: [{ id: 'a' }], strips: [{ kind: 'viaduct', p: [[-500, 0, 500, 0, 900, 0], [-500, 5000, 500, 5000, 900, 0]] }] };
  const at = (x, z, more) => ({ point: [x, z], baseY: 0, ...more });
  const data = withViaducts({ mobility: { roads: [{ sourceId: 'osm/way/7' }, { sourceId: 'osm/way/8' }], bridges: [{ sourceId: 'osm/way/7' }, { sourceId: 'bridges/7' }] },
    street: { lamps: [at(0, 20, { heightM: 4.6 }), at(0, 20, { heightM: 9 }), at(20, 20, { heightM: 9 })], signals: [] }, vegetation: { trees: [at(0, 30), at(30, 30)] } }, made);
  assert.deepEqual(data.mobility.roads.map(item => item.sourceId), ['osm/way/8']);
  assert.deepEqual(data.mobility.bridges.map(item => item.sourceId), ['bridges/7']);
  assert.equal(data.street.lamps.length, 2);
  assert.equal(data.vegetation.trees.length, 1);
  assert.equal(data.street.footbridges.length, 1);
});

test('a footbridge the source data does not confirm is not built, and a recorded one is', () => {
  const list = name => JSON.parse(readFileSync(new URL(`../tools/geography/${name}.json`, import.meta.url)));
  const invented = list('invented-bridges'), recorded = list('recorded-footbridges');
  const hidden = files.flatMap(made => made.noFoot ?? []), strips = new Set(files.flatMap(made => made.strips.map(strip => String(strip.id))));
  assert.deepEqual(hidden.toSorted(), invented.footbridge.toSorted());
  for (const id of invented.road) assert.ok(!strips.has(id), id);
  const built = files.flatMap(made => made.footbridges.filter(item => item.wideM));
  assert.deepEqual(built.map(item => item.id).toSorted(), recorded.map(item => item.id));
  const data = withViaducts({ mobility: { roads: [], bridges: [] }, street: { lamps: [], signals: [], footbridges: [{ id: 'street_objects/footbridge/1' }, { id: 'street_objects/footbridge/2' }] }, vegetation: { trees: [] } },
    { hide: [], strips: [], footbridges: [], noFoot: ['street_objects/footbridge/1'] });
  assert.deepEqual(data.street.footbridges.map(item => item.id), ['street_objects/footbridge/2']);
});

test('상판은 꼬이지 않고 폭이 한 사각형에서 2m 넘게 바뀌지 않는다', () => {
  // 고치기 전에는 자기교차 53곳, 가장자리 후퇴 51곳, 2m 이상 점프 143곳(최대 17.95m)이었다.
  const { quads, bowties, reversed, jumps } = stripStats();
  assert.ok(quads > 17000, String(quads));
  assert.deepEqual({ bowties, reversed, jumps }, { bowties: [], reversed: [], jumps: [] });
});

test('도로 고가의 교각은 차로에 서지 않는다', () => {
  // 고치기 전에는 차도 면 안 260개, 그 가운데 차로 안 139개였다. 남은 하나(-21_-1#56)는 설 자리가 없다.
  const { standing, paved, running } = pierStats();
  assert.ok(standing > 3800, String(standing));
  assert.ok(paved.length <= 58, String(paved.length));
  assert.ok(running.length <= 1, String(running));
});

test('방호벽은 상판의 차로를 막지 않고, 다리 난간은 램프 안에 남지 않는다', () => {
  // 고치기 전에는 방호벽 2,017m, 난간 256m였다. 남은 표본 하나는 열린 자리 바로 옆이다.
  const { parapet, rails } = mergeStats();
  assert.ok(parapet <= .25, String(parapet));
  assert.equal(rails, 0);
});

test('두 고가가 잇는 이음에서 폭이 0.5m 넘게 어긋나지 않는다. 셋째 갈래가 있는 마디 둘은 갈림길이다', () => {
  const { joints, uneven } = jointStats();
  assert.ok(joints > 250, String(joints));
  assert.deepEqual(uneven.map(([a, b]) => [a, b].join(' ')), ['-21_13/428769860 -21_13/600777640', '-21_5/611992987 -21_5/ramp/172789467']);
});
