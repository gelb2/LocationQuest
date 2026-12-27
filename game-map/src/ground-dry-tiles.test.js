// 정본: [가려진 면을 칠하지 않는다](../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 마른 칸의 땅은 화소를 버리는 명령 없이 그린다. 실제 조각에서 앞 셰이더가 버렸을 화소가 마른 칸에 하나도 없고, 평면도 밖을 버리는 줄이 버릴 화소도 없는지 본다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { paintedTile, tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsAt } from './mapped/polygon-coverage.js';
import { tileShapes } from './world-real/tile-shapes.js';

const size = 512, half = 480, texel = 2 * half / size;
const cities = { 서울: '../public/cities/seoul/tiles/', 광주: '../public/tiles/' };
function readTile(city, id) {
  const root = new URL(cities[city], import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  return tileScene(index, id, Object.fromEntries(tileLayers.map(layer => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return [layer, JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file))];
  })));
}
/** 물 그림(terrain-mask.js)에서 0보다 클 수 있는 화소. 외곽선이 지나는 화소와 그 둘레 한 화소, 가운데가 물 안인 화소다. 네모 안의 수를 바로 세게 더해 둔다. */
function painted(water) {
  const wet = new Uint8Array(size * size), at = value => Math.floor((value + half) / texel);
  const mark = (x, z) => { for (let r = at(z) - 1; r <= at(z) + 1; r++) for (let c = at(x) - 1; c <= at(x) + 1; c++) if (r >= 0 && c >= 0 && r < size && c < size) wet[r * size + c] = 1; };
  for (const item of water) {
    for (const ring of [item.ring, ...item.holes]) for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], parts = Math.ceil(Math.hypot(bx - ax, bz - az) / .5) || 1;
      for (let k = 0; k <= parts; k++) mark(ax + (bx - ax) * k / parts, az + (bz - az) * k / parts);
    }
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!wet[r * size + c] && containsAt(item, (c + .5) * texel - half, (r + .5) * texel - half)) wet[r * size + c] = 1;
  }
  const sums = new Uint32Array((size + 1) ** 2);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) sums[(r + 1) * (size + 1) + c + 1] = wet[r * size + c] + sums[r * (size + 1) + c + 1] + sums[(r + 1) * (size + 1) + c] - sums[r * (size + 1) + c];
  const edge = value => Math.max(0, Math.min(size, value));
  /** 이 네모 안에서 이중선형으로 읽을 수 있는 화소 가운데 물이 닿은 것의 수. */
  return (west, north, east, south) => {
    const c0 = edge(at(west - texel / 2)), c1 = edge(at(east + texel / 2) + 1), r0 = edge(at(north - texel / 2)), r1 = edge(at(south + texel / 2) + 1);
    return sums[r1 * (size + 1) + c1] - sums[r0 * (size + 1) + c1] - sums[r1 * (size + 1) + c0] + sums[r0 * (size + 1) + c0];
  };
}

for (const [city, id, place, look] of [
  ['서울', '-12_-1', '을지로와 청계천', ({ dry, wet }) => dry > wet * 4],
  ['서울', '-17_3', '여의도 물가와 한강 다리', ({ wet, data }) => wet > 0 && data.mobility.bridges.filter(bridge => bridge.crossesWater).length > 3],
  ['서울', '-27_4', '이웃 조각의 물이 변까지 온 자리', ({ dryAtEast }) => dryAtEast > 0],
  ['서울', '-26_4', '물이 조각의 변에서 잘린 자리', ({ wetAtWest }) => wetAtWest > 0],
  ['광주', '16_11', '광주의 하천', ({ dry, wet }) => dry > 0 && wet > 0],
]) test(`${city} ${id} ${place}: 마른 칸에는 앞 셰이더가 버릴 화소가 없다`, () => {
  const data = readTile(city, id), { water } = data.surface, { ground: { position, index }, groundSpans: { count, start, sizes, boxes, wet, hasWet } } = tileShapes(data, [], false, undefined, true);
  // 조각의 땅과 둘레의 벽은 모두 평면도 안이다. 평면도 밖을 버리는 줄을 빼도 사라지거나 생기는 화소가 없다.
  for (let i = 0; i < position.length; i += 3) assert.ok(Math.abs(position[i]) <= half && Math.abs(position[i + 2]) <= half, `평면도 밖의 꼭짓점 ${position[i]}, ${position[i + 2]}`);
  const reads = painted(water), seen = { data, dry: 0, wet: 0, dryAtEast: 0, wetAtWest: 0 }, steps = sizes.length / count;
  let sent = 0;
  for (let n = 0; n < count; n++) {
    sent += sizes[n * steps];
    seen[wet[n] ? 'wet' : 'dry']++;
    if (!wet[n] && boxes[n * 6 + 3] === half) seen.dryAtEast++;
    if (wet[n] && boxes[n * 6] === -half) seen.wetAtWest++;
    if (wet[n]) continue;
    // 칸의 상자가 아니라 실제로 보내는 삼각형으로 본다. 다리와 지하차도로 잘게 나뉜 땅도 여기에 든다.
    for (let i = start[n]; i < start[n] + sizes[n * steps]; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], xs = [position[a], position[b], position[c]], zs = [position[a + 2], position[b + 2], position[c + 2]];
      assert.equal(reads(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)), 0, `${n}번 칸의 삼각형이 물 그림에 닿는다`);
    }
  }
  assert.deepEqual([sent, hasWet], [index.length, wet.includes(1)], '칸을 모두 보내면 땅 전체다');
  assert.ok(look(seen), JSON.stringify({ ...seen, data: undefined }));
  // 이웃에서 건너온 자료는 건물, 나무, 다리뿐이다. 이웃의 물을 이 조각의 평면도에 칠하기 시작하면 물 칸도 그 물로 골라야 한다.
  assert.equal(paintedTile(data).surface, data.surface);
});
