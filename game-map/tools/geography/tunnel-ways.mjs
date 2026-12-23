// 터널 목록의 조각마다 입구 자리를 지나는 도로망의 선을 `ways`에 적는다. tunnel_records.py가 부른다. 정본: design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeRoads } from '../../src/battle/navigation-data.js';

const path = new URL('../../src/world-real/tunnel-records.json', import.meta.url), tiles = JSON.parse(readFileSync(path));
const net = decodeRoads(gunzipSync(readFileSync(new URL('../../public/cities/seoul/navigation/roads.bin.gz', import.meta.url))));
const size = 960, reach = 8;
for (const [id, tile] of Object.entries(tiles)) {
  const [east, south] = id.split('_').map(Number), ox = (east + .5) * size, oz = (south + .5) * size, ways = [];
  const boxes = tile.records.filter(row => row.role === 'tunnel_area').map(({ ring }) => [Math.min(...ring.map(p => p[0])) - reach, Math.min(...ring.map(p => p[1])) - reach, Math.max(...ring.map(p => p[0])) + reach, Math.max(...ring.map(p => p[1])) + reach]);
  for (let at = 0; at < net.links.length; at += 3) {
    const [a, b] = [net.links[at], net.links[at + 1]].map(n => [net.nodes[n * 2] - ox, net.nodes[n * 2 + 1] - oz]);
    if (boxes.some(([west, north, right, bottom]) => Math.max(a[0], b[0]) >= west && Math.min(a[0], b[0]) <= right && Math.max(a[1], b[1]) >= north && Math.min(a[1], b[1]) <= bottom)) ways.push([a, b]);
  }
  tile.ways = ways;
}
writeFileSync(path, JSON.stringify(tiles) + '\n');
