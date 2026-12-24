// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 빌드의 마지막 단계: 첫 화면 비행이 지나는 조각의 파일을 묶음 몇 개로 이어 붙여 flight/<차례>-<해시>.bin에 적고, tiles/index.json의 flight에 이름을 넣는다.
// 조각과 건물의 파일 이름은 같은 빌드의 목록에서 읽는다. 파일을 고치는 단계가 모두 끝난 뒤에 돌린다.
//   node game-map/tools/pack-flight.mjs <빌드한 cities/seoul 폴더>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tileFrame } from '../src/mapped/tile-index.js';
import { flightLead, flightTiles, makeFlyover } from '../src/world-real/flyover.js';

const packBytes = 6e6;

/** 조각 하나를 여는 데 드는 파일의 이름. 지도가 부르는 이름과 같다(mapped/load-scene.js fetchPacked). */
export function tileFiles(root, index, buildings, id) {
  const files = [];
  for (const [name, [digest, size, key]] of Object.entries(index.tiles[id].layers)) {
    const plain = `tiles/${id}/${name}-${key ? key + '.bin' : digest.slice(0, 12) + '.json'}`, packed = existsSync(join(root, plain + '.gz'));
    if (packed) files.push(plain + '.gz');
    // 압축본이 더 큰 작은 층은 지도가 원본을 이어 부른다.
    if (!packed || readFileSync(join(root, plain + '.gz')).length > size) files.push(plain);
  }
  if (buildings?.tiles?.[id]) files.push(`buildings/tiles/${id}-${buildings.tiles[id]}.json.gz`);
  if (buildings?.meshes?.[id]) files.push(`buildings/meshes/${id}-${buildings.meshes[id]}.bin.gz`);
  return files;
}

export function packFlight(root, limit = packBytes) {
  const path = join(root, 'tiles/index.json'), index = JSON.parse(readFileSync(path)), list = join(root, 'buildings/current.json');
  const buildings = existsSync(list) ? JSON.parse(readFileSync(list)) : undefined;
  const frame = tileFrame(index, Object.keys(index.regions)[0]), flight = makeFlyover(frame), arrivals = new Map();
  // 화면 비율마다 보이는 조각이 다르면 모두 담는다.
  for (const [width, height] of [[844, 390], [1024, 768], [1280, 720], [2560, 1080], [390, 844]]) {
    flight.resize(width, height);
    const { ordered, first } = flightTiles(flight, frame);
    ordered.forEach(([id, at], place) => { if (index.tiles[id]) arrivals.set(id, Math.min(arrivals.get(id) ?? Infinity, place < first || at <= flightLead ? 0 : at)); });
  }
  const out = join(root, 'flight');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const packs = [];
  let tiles = [], files = [], bytes = 0;
  function finish() {
    if (!files.length) return;
    const head = Buffer.from(JSON.stringify(files.map(([name, data]) => [name, data.length]))), size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    const body = Buffer.concat([size, head, ...files.map(([, data]) => data)]);
    const file = `flight/${packs.length}-${createHash('sha256').update(body).digest('hex').slice(0, 12)}.bin`;
    writeFileSync(join(root, file), body);
    packs.push({ file, bytes: body.length, tiles });
    tiles = []; files = []; bytes = 0;
  }
  for (const [id] of [...arrivals].sort((a, b) => a[1] - b[1])) {
    const own = tileFiles(root, index, buildings, id).map(name => [name, readFileSync(join(root, name))]), size = own.reduce((sum, [, data]) => sum + data.length, 0);
    if (bytes && bytes + size > limit) finish();
    tiles.push(id); files.push(...own); bytes += size;
  }
  finish();
  writeFileSync(path, JSON.stringify({ ...index, flight: { packs } }));
  return packs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const pack of packFlight(process.argv[2])) console.log(pack.file, pack.tiles.length + '조각', (pack.bytes / 1e6).toFixed(1) + 'MB');
