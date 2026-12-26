// 정본: [맞닿은 물 면](../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { index, sceneOf } from '../tools/battle-starts.mjs';
import { opened, seamTable } from '../tools/geography/water-seams.mjs';
import { groundSampler } from './mapped/spatial.js';
import { tileFrame } from './mapped/tile-index.js';
import { levelsOf } from './mapped/water-falls.js';
import { hanWaterY } from './mapped/water-level.js';

const table = JSON.parse(readFileSync(new URL('./mapped/water-seams.json', import.meta.url))), frame = tileFrame(index, Object.keys(index.regions)[0]);
const drawn = id => {
  const data = sceneOf(id), [ox, oz] = frame.middle(id);
  return { data, water: data.surface.water, ground: groundSampler(data.elevation), levelOf: levelsOf(data, (x, z) => frame.level(x + ox, z + oz) ?? data.elevation.waterY, x => hanWaterY(frame.easting(x + ox))) };
};
const holds = ({ ring, holes }, x, z) => [ring, ...holes].reduce((inside, each) => {
  for (let i = 1; i < each.length; i++) {
    const [ax, az] = each[i - 1], [bx, bz] = each[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}, false);
/** 이웃한 두 조각이 함께 쓰는 변(동쪽 `e`, 남쪽 `s`)의 2m 마다 놓는 수면의 차. */
function steps(here, there, side, onlySource) {
  const gaps = [];
  for (let at = -479; at < 480; at += 2) {
    const [a, b] = [[here, 1], [there, -1]].map(([tile, end]) => {
      const point = far => side === 'e' ? [end * far, at] : [at, end * far], item = tile.water.find(water => holds(water, ...point(479.98)));
      return item && (!onlySource || item.sourceId === onlySource) ? tile.levelOf(item)(...point(480)) : undefined;
    });
    if (a !== undefined && b !== undefined) gaps.push(Math.abs(a - b));
  }
  return gaps;
}

test('삼성동 개천의 수면은 조각이 바뀌는 자리에서 이어진다', () => {
  // 조각 -18_10 의 넓은 물이 동쪽 -17_10 과 남쪽 -18_11 의 개울과 만난다. 저마다 제 땅만 보면 0.51m 와 1.36m 어긋난다.
  for (const [there, side, apart] of [['-17_10', 'e', .4], ['-18_11', 's', 1.2]]) {
    const before = steps(opened('-18_10'), opened(there), side, 'streams/water/3870'), after = steps(drawn('-18_10'), drawn(there), side, 'streams/water/3870');
    assert.ok(before.length >= 10 && Math.max(...before) > apart, `${there} ${before.length} ${Math.max(...before)}`);
    assert.ok(Math.max(...after) < .06, `${there} ${Math.max(...after).toFixed(2)}m`);
  }
});

test('조각 변의 수면표는 지금 조각과 맞고, 이웃한 두 조각의 물이 그 높이에서 만난다', () => {
  // 넓은 물끼리, 넓은 물과 개울, 개울끼리, 한강과 만나는 자리. 전체는 water-seams.mjs --check 가 본다.
  for (const id of ['-17_10', '-22_4', '-7_-12', '2_-2', '-3_7']) {
    const made = seamTable(new Set([id])), sides = [[id, 'e'], [id, 's']];
    for (const [tile, side] of sides) assert.deepEqual(table[tile]?.[side], made[tile]?.[side], `${tile} ${side}: water-seams.mjs 를 다시 돌린다`);
  }
  const gaps = steps(drawn('-7_-12'), drawn('-6_-12'), 'e');
  assert.ok(gaps.length > 50 && Math.max(...gaps) < .06, `${Math.max(...gaps).toFixed(2)}m`);
});

test('변에서 이웃과 맞춘 개울도 제 둘레 땅보다 낮게 흐른다', () => {
  for (const id of ['-17_10', '-7_-12', '-6_-12']) {
    const tile = drawn(id);
    let points = 0;
    for (const item of tile.water) if (item.role === 'stream' && !item.wide) for (const [x, z] of item.ring) if (Math.max(Math.abs(x), Math.abs(z)) > 420) {
      points++;
      assert.ok(tile.levelOf(item)(x, z) <= tile.ground(x, z) + .05, `${id} ${item.id} ${x},${z}`);
    }
    assert.ok(points > 0, id);
  }
});

test('광주시 조각은 이 표를 읽지 않는다', () => {
  // 두 도시의 조각 번호가 하나 겹친다.
  const data = sceneOf('-17_10'), river = () => 0, item = data.surface.water.find(({ sourceId }) => sourceId === 'streams/water/3870');
  const other = { ...data, manifest: { ...data.manifest, recordedWalls: false } }, plain = { ...other, seams: [] };
  for (const point of item.ring) assert.equal(levelsOf(other, river, river)(item)(...point), levelsOf(plain, river, river)(item)(...point));
});
