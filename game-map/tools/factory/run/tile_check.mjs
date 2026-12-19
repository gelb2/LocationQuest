// Checks the tile folder the factory built: the list's form (the map's own checkIndex), every layer file's size and hash, and that each building's ring is closed.
// Usage: node tile_check.mjs <tiles folder> [tile,tile…]   Prints {"tiles":n,"layers":n,"buildings":n} and exits 1 with the first problem on stderr.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const { checkIndex } = await import(join(resolve(here, '../../..'), 'src/mapped/tile-index.js'));
const folder = resolve(process.argv[2]);
const index = checkIndex(JSON.parse(readFileSync(join(folder, 'index.json'))));
const ids = process.argv[3] ? process.argv[3].split(',') : Object.keys(index.tiles);
const problems = [];
let layers = 0, buildings = 0;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const id of ids) {
  const entry = index.tiles[id];
  if (!entry) { problems.push(id + ' 목록에 없음'); continue; }
  for (const [name, [hash, bytes]] of Object.entries(entry.layers)) {
    const base = join(folder, id, name + '-' + hash.slice(0, 12) + '.json');
    const packed = existsSync(base + '.gz');
    if (!packed && !existsSync(base)) { problems.push(`${id} ${name} 파일 없음`); continue; }
    const raw = packed ? gunzipSync(readFileSync(base + '.gz')) : readFileSync(base);
    if (raw.length !== bytes || digest(raw) !== hash) problems.push(`${id} ${name} 해시나 크기가 목록과 다름`);
    const layer = JSON.parse(raw);
    if (layer.schemaVersion !== 1 || layer.layer !== name || layer.tile !== id) problems.push(`${id} ${name} 머리가 다름`);
    layers++;
    if (name === 'structures') {
      for (const item of layer.data.buildings) {
        buildings++;
        const ring = item.ring;
        if (!ring || ring.length < 4 || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1] || !ring.flat().every(Number.isFinite)) problems.push(`${id} ${item.id} 윤곽이 닫히지 않음`);
      }
    }
  }
}
if (problems.length) { console.error(problems.slice(0, 20).join('\n')); process.exit(1); }
console.log(JSON.stringify({ tiles: ids.length, layers, buildings }));
