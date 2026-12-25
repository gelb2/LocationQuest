// 정본: [고가도로에 덮인 하천](../../design/TERRAIN-DATA-CANON.md#고가도로에-덮인-하천)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { tileFrame } from './mapped/tile-index.js';
import { groundSampler } from './mapped/spatial.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root))), frame = tileFrame(index, Object.keys(index.regions)[0]);
const read = (id, layer) => {
  const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file)).data;
};
const streams = ['-17_-3', '-17_-2', '-18_-3', '-18_-2', '-19_-2', '-19_-1', '-20_-1', '-8_-2'], half = index.grid.size / 2;

test('내부순환로에 덮인 홍제천과 청계천의 수면은 100m 둘레의 가장 높은 땅보다 낮다', () => {
  const high = [];
  let points = 0;
  for (const id of streams) {
    const ground = groundSampler(read(id, 'elevation')), [ox, oz] = frame.middle(id);
    for (const { role, ring } of read(id, 'surface').water) if (role === 'surface') for (const [x, z] of ring) {
      if (Math.max(Math.abs(x), Math.abs(z)) > half) continue;
      points++;
      const y = frame.level(x + ox, z + oz), banks = [];
      for (let turn = 0; turn < 8; turn++) { const u = x + 100 * Math.cos(turn * Math.PI / 4), v = z + 100 * Math.sin(turn * Math.PI / 4); if (Math.max(Math.abs(u), Math.abs(v)) <= half) banks.push(ground(u, v)); }
      if (banks.length > 3 && y > Math.max(...banks)) high.push(`${id} ${x},${z} ${(y - Math.max(...banks)).toFixed(1)}m`);
    }
  }
  assert.ok(points > 150, String(points));
  assert.deepEqual(high, []);
});

test('물 높이를 고친 조각의 땅은 그 하천을 이웃한 조각과 가장자리에서 같은 높이로 만난다', () => {
  const apart = [], pitch = 12;
  for (const id of streams) {
    const [col, row] = id.split('_').map(Number), mine = read(id, 'elevation'), at = (data, x, z) => data.heights[Math.round((z - data.origin[1]) / pitch) * data.cols + Math.round((x - data.origin[0]) / pitch)];
    for (const [dc, dr] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const other = `${col + dc}_${row + dr}`;
      if (!streams.includes(other) && !['-21_-1', '-7_-2', '-9_-2'].includes(other)) continue;
      const theirs = read(other, 'elevation');
      for (let t = -half; t <= half; t += pitch) {
        const [x, z] = dc ? [dc * half, t] : [t, dr * half], gap = Math.abs(at(mine, x, z) - at(theirs, x - dc * index.grid.size, z - dr * index.grid.size));
        if (gap > .5) apart.push(`${id} ${other} ${x},${z} ${gap.toFixed(1)}m`);
      }
    }
  }
  assert.deepEqual(apart, []);
});
