// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// 빌드한 도시 폴더에서 모든 조각의 묶음을 지도가 읽는 함수로 나눠, 낱개 파일과 바이트까지 같은지, 층을 풀면 목록의 크기·해시와 같은지 본다.
//   node verification/check-tile-bundles.mjs public/game-map/cities/seoul
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { besideWorker } from '../cloudflare/keep.mjs';
import { tileFiles } from '../game-map/tools/pack-flight.mjs';
import { restoreCoordinates } from '../game-map/src/mapped/coordinate-stream.js';
import { layerFile, tileLayers } from '../game-map/src/mapped/load-tiles.js';
import { splitPack } from '../game-map/src/mapped/map-shelf.js';

const root = process.argv[2];
const json = path => JSON.parse(readFileSync(join(root, path)));
const index = json('tiles/index.json'), bundles = json('tiles/bundles.json').tiles, buildings = existsSync(join(root, 'buildings/current.json')) ? json('buildings/current.json') : undefined;
const bad = [], inside = new Set(), sizes = [];
let layers = 0, entries = 0;
for (const [id, tile] of Object.entries(index.tiles)) {
  if (!bundles[id]) { bad.push(id + ': 묶음 없음'); continue; }
  const body = readFileSync(join(root, bundles[id])), files = new Map();
  sizes.push(body.length);
  await splitPack(new Response(body).body, { file: (name, data) => { files.set(name, Buffer.from(data)); } });
  for (const [name, data] of files) { entries++; inside.add(name); if (!data.equals(readFileSync(join(root, name)))) bad.push(name + ': 바이트가 다름'); }
  for (const name of tileFiles(root, index, buildings, id)) if (!files.has(name)) bad.push(id + ': 묶음에 없음 ' + name);
  for (const name of tileLayers) {
    const [digest, size, key] = tile.layers[name], path = `tiles/${id}/${name}-${layerFile(tile.layers[name])}`;
    const sent = files.get(path + '.gz') ?? files.get(path);
    if (!sent) { bad.push(path + ': 지도가 부르는 층 없음'); continue; }
    const plain = sent[0] === 0x1f && sent[1] === 0x8b ? gunzipSync(sent) : sent, bytes = key ? restoreCoordinates(plain, size) : plain;
    if (bytes.length !== size || createHash('sha256').update(bytes).digest('hex') !== digest) bad.push(path + ': 목록과 해시가 다름');
    else layers++;
  }
}
// 싣지 않는 파일 가운데 지도가 부르는 것은 모두 묶음에 있어야 한다. 좌표를 줄인 층의 옛 JSON은 지도가 부르지 않는다.
const all = readdirSync(root, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(join(root, '/').length));
const dropped = all.filter(path => !besideWorker(path) && !inside.has(path));
const unused = { '좌표를 줄인 층의 JSON': 0, '어느 조각도 부르지 않는 부품 모형': 0 };
for (const path of dropped) {
  const layer = /^tiles\/(-?\d+_-?\d+)\/([a-z]+)-[0-9a-f]{12}\.json(?:\.gz)?$/.exec(path);
  if (layer && index.tiles[layer[1]]?.layers[layer[2]]?.[2]) unused['좌표를 줄인 층의 JSON']++;
  else if (path.startsWith('buildings/models/')) unused['어느 조각도 부르지 않는 부품 모형']++;
  else bad.push(path + ': 싣지 않는데 묶음에도 없음');
}
sizes.sort((a, b) => a - b);
const kept = all.length - dropped.length - inside.size + [...inside].filter(besideWorker).length;
console.log(`조각 ${Object.keys(index.tiles).length}개, 묶음 속 파일 ${entries}개, 해시가 같은 층 ${layers}개`);
console.log(`도시 파일 ${all.length}개 → 정적 파일 ${kept}개. 묶음 가운데 ${(sizes[sizes.length >> 1] / 1e3).toFixed(0)}KB, 가장 큰 것 ${(sizes.at(-1) / 1e6).toFixed(2)}MB. 싣지 않고 묶지도 않는 파일 ${JSON.stringify(unused)}`);
for (const line of bad.slice(0, 20)) console.error(line);
if (bad.length || sizes.at(-1) > 25 * 1024 * 1024) { console.error(`틀린 것 ${bad.length}개`); process.exit(1); }
