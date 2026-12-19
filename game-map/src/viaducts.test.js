// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Group } from 'three';
import { sections, undersides, withViaducts } from './mapped/viaducts.js';
import { drain } from './world-real/steps.js';
import { viaductSteps } from './world-real/viaducts.js';

const folder = new URL('./world-real/viaducts/', import.meta.url);
const files = readdirSync(folder).map(name => JSON.parse(readFileSync(new URL(name, folder))));
const flat = made => ({ elevation: { waterY: 0 }, surface: { water: [] }, viaducts: made });
const mats = Object.fromEntries(['deck', 'bridge', 'laneWhite', 'laneYellow', 'darkMetal'].map(name => [name, {}]));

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
