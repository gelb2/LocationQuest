// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { groundSampler } from './mapped/spatial.js';

// 서울은 level_seams.py가 0.05m까지 맞춘다. 광주의 조각은 자료를 만들 때 이어 붙인다.
const cities = { 서울: ['../public/cities/seoul/tiles/', .06], 광주: ['../public/tiles/', .3] };
for (const [name, [path, most]] of Object.entries(cities)) {
  const root = new URL(path, import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root))), { size, pitch } = index.grid, half = size / 2;
  const read = (id, layer) => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file)).data;
  };
  const grounds = new Map(Object.keys(index.tiles).map(id => [id, groundSampler(read(id, 'elevation'))]));
  test(`${name}의 이웃한 조각은 맞닿은 선에서 땅 높이가 ${most}m 넘게 다르지 않다`, () => {
    const apart = [];
    let points = 0;
    for (const [id, ground] of grounds) {
      const [col, row] = id.split('_').map(Number);
      for (const [other, here, there] of [[`${col + 1}_${row}`, at => [half, at], at => [-half, at]], [`${col}_${row + 1}`, at => [at, half], at => [at, -half]]]) {
        const next = grounds.get(other);
        if (!next) continue;
        let gap = 0;
        for (let at = -half; at <= half; at += pitch) {
          gap = Math.max(gap, Math.abs(ground(...here(at)) - next(...there(at))));
          points++;
        }
        if (gap > most) apart.push(`${id}/${other} ${gap.toFixed(2)}m`);
      }
    }
    assert.ok(points > 80000, String(points));
    assert.deepEqual(apart, []);
  });
  test(`${name}의 가로등과 신호등은 제자리의 땅에 선다`, () => {
    const off = [];
    let count = 0;
    for (const [id, ground] of grounds) for (const { point, baseY } of Object.values(read(id, 'street')).flat()) {
      if (baseY === undefined || !point) continue;
      count++;
      if (Math.abs(baseY - ground(...point)) > .3) off.push(`${id} ${point} ${(baseY - ground(...point)).toFixed(2)}m`);
    }
    assert.ok(count > 1000, String(count));
    // 물가 옹벽에 걸친 열세 곳은 높이를 정한 뒤 옆의 땅이 물에 맞춰 바뀌었다.
    assert.ok(off.length <= count * .0001, `${off.length} / ${count}: ${off.slice(0, 12).join(' | ')}`);
  });
}
