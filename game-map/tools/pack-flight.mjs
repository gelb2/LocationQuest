// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 빌드의 마지막 단계: 첫 화면 비행이 지나는 조각과 작전 화면에서 고르는 출발지 12곳의 조각을 묶음 몇 개로 이어 붙인다.
// flight/<차례>-<해시>.bin과 starts/<차례>-<해시>.bin에 적고, tiles/index.json의 flight와 starts에 이름을 넣는다.
// 조각과 건물의 파일 이름은 같은 빌드의 목록에서 읽는다. 파일을 고치는 단계가 모두 끝난 뒤에 돌린다.
//   node game-map/tools/pack-flight.mjs <빌드한 cities/seoul 폴더>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { argosPlans } from '../src/battle/argos-plans.js';
import { defaultOrigin } from '../src/battle/operation-plan.js';
import { readRoads } from '../src/battle/navigation-data.js';
import { cityGraph, roadOrigin } from '../src/battle/navigation-graph.js';
import { partsHash } from '../src/mapped/building-settings.js';
import { epsg5186, tileFrame } from '../src/mapped/tile-index.js';
import { flightLead, flightTiles, landingArea, makeFlyover } from '../src/world-real/flyover.js';
import { tileReach } from '../src/world-real/tile-stream.js';

const packBytes = 6e6;

/** 조각 하나를 여는 데 드는 파일의 이름. 지도가 부르는 이름과 같다(mapped/load-scene.js fetchPacked). */
export function tileFiles(root, index, buildings, id) {
  const files = [], settings = buildings?.tiles?.[id] && `buildings/tiles/${id}-${buildings.tiles[id]}.json.gz`;
  // 부품 모형은 조각의 설정을 읽은 뒤에 부르므로 앞에 둔다.
  if (settings) {
    const hashes = new Set(Object.values(JSON.parse(gunzipSync(readFileSync(join(root, settings)))).buildings).map(partsHash));
    for (const hash of hashes) if (hash && existsSync(join(root, `buildings/models/${hash}.json.gz`))) files.push(`buildings/models/${hash}.json.gz`);
  }
  for (const [name, [digest, size, key]] of Object.entries(index.tiles[id].layers)) {
    const plain = `tiles/${id}/${name}-${key ? key + '.bin' : digest.slice(0, 12) + '.json'}`, packed = existsSync(join(root, plain + '.gz'));
    if (packed) files.push(plain + '.gz');
    // 압축본이 더 큰 작은 층은 지도가 원본을 이어 부른다.
    if (!packed || readFileSync(join(root, plain + '.gz')).length > size) files.push(plain);
  }
  if (settings) files.push(settings);
  if (buildings?.meshes?.[id]) files.push(`buildings/meshes/${id}-${buildings.meshes[id]}.bin.gz`);
  return files;
}

/** 출발지마다 내려앉을 때 짓는 조각. 기본 출발지가 맨 앞이다. 작전 화면은 핀을 누를 때 핀의 자리를, 길을 찾은 뒤에 `snap` 으로 길에 맞춘 자리를 준비한다. */
export function startTiles(index, frame, snap = () => undefined, reach = tileReach(true, { battle: true }).open) {
  const { west, north } = index.grid, [east0, north0] = index.regions[Object.keys(index.regions)[0]];
  const argos = argosPlans({ point(lon, lat) { const [east, y] = epsg5186(lon, lat); return [east - west, north - y]; } }), first = defaultOrigin(argos);
  return [first, ...argos.candidates.filter(({ id }) => id !== first.id)].map(({ at }) => [...new Set([at, snap(at) ?? at].flatMap(([x, z]) => {
    const spot = { x: x + west - east0, z: z + north0 - north };
    return [...landingArea(frame, spot), ...frame.around(spot.x, spot.z, reach).map(({ id }) => id)];
  }))].filter(id => index.tiles[id]));
}

export async function packFlight(root, limit = packBytes) {
  const path = join(root, 'tiles/index.json'), index = JSON.parse(readFileSync(path)), list = join(root, 'buildings/current.json');
  const buildings = existsSync(list) ? JSON.parse(readFileSync(list)) : undefined;
  const frame = tileFrame(index, Object.keys(index.regions)[0]), flight = makeFlyover(frame), arrivals = new Map();
  // 화면 비율마다 보이는 조각이 다르면 모두 담는다.
  for (const [width, height] of [[844, 390], [1024, 768], [1280, 720], [2560, 1080], [390, 844]]) {
    flight.resize(width, height);
    const { ordered, first } = flightTiles(flight, frame);
    ordered.forEach(([id, at], place) => { if (index.tiles[id]) arrivals.set(id, Math.min(arrivals.get(id) ?? Infinity, place < first || at <= flightLead ? 0 : at)); });
  }
  const packed = new Set(), flying = [...arrivals].sort((a, b) => a[1] - b[1]).map(([id]) => id);
  const packs = pack(root, 'flight', flying, limit, id => tileFiles(root, index, buildings, id));
  for (const id of flying) packed.add(id);
  const roads = join(root, 'navigation/roads.bin.gz'), net = existsSync(roads) && cityGraph(await readRoads(new Response(readFileSync(roads))));
  const starts = [], [first, ...others] = startTiles(index, frame, net ? at => roadOrigin(net, at) : undefined);
  // 기본 출발지는 로딩에서 짓는다. 혼자 한 묶음으로 두어 먼저 받는다.
  for (const ids of [first, others.flat()]) {
    const rest = [...new Set(ids)].filter(id => !packed.has(id));
    for (const id of rest) packed.add(id);
    starts.push(...pack(root, 'starts', rest, limit, id => tileFiles(root, index, buildings, id), starts.length));
  }
  writeFileSync(path, JSON.stringify({ ...index, flight: { packs }, starts: { packs: starts } }));
  return { flight: packs, starts };
}

/** 조각의 파일을 차례대로 `limit` 바이트 안팎의 묶음으로 잇는다. */
function pack(root, folder, ids, limit, filesOf, from = 0) {
  const out = join(root, folder);
  if (!from) rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const packs = [];
  let tiles = [], files = [], bytes = 0;
  function finish() {
    if (!files.length) return;
    const head = Buffer.from(JSON.stringify(files.map(([name, data]) => [name, data.length]))), size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    const body = Buffer.concat([size, head, ...files.map(([, data]) => data)]);
    const file = `${folder}/${from + packs.length}-${createHash('sha256').update(body).digest('hex').slice(0, 12)}.bin`;
    writeFileSync(join(root, file), body);
    packs.push({ file, bytes: body.length, tiles });
    tiles = []; files = []; bytes = 0;
  }
  for (const id of ids) {
    const own = filesOf(id).map(name => [name, readFileSync(join(root, name))]), size = own.reduce((sum, [, data]) => sum + data.length, 0);
    if (bytes && bytes + size > limit) finish();
    tiles.push(id); files.push(...own); bytes += size;
  }
  finish();
  return packs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const pack of Object.values(await packFlight(process.argv[2])).flat()) console.log(pack.file, pack.tiles.length + '조각', (pack.bytes / 1e6).toFixed(1) + 'MB');
