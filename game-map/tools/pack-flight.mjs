// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 빌드의 마지막 단계: 첫 화면 비행이 지나는 조각과 작전 화면에서 고르는 출발지 12곳의 조각을 조각마다 묶음 하나로 이어 붙인다.
// flight/, starts/, wide/에 <조각>-<해시>.bin으로 적고, tiles/index.json의 flight, starts, wide에 이름을 넣는다. wide는 전투의 둘레가 넓은 데스크톱만 받는다.
// 동네를 옮길 때 쓰는 모든 구역의 목록·고도·장소는 lists/ 의 묶음 하나로 잇고 index.json의 lists에 이름을 넣는다.
// 조각과 건물의 파일 이름은 같은 빌드의 목록에서 읽는다. 파일을 고치는 단계가 모두 끝난 뒤에 돌린다.
//   node game-map/tools/pack-flight.mjs <빌드한 cities/seoul 폴더>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { argosPlans } from '../src/battle/argos-plans.js';
import { defaultOrigin, presetsFromStart, stopToRoad } from '../src/battle/operation-plan.js';
import { readRoads } from '../src/battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from '../src/battle/navigation-graph.js';
import { partsHash } from '../src/mapped/building-settings.js';
import { launchTiles } from '../src/world-real/launch-files.js';
import { epsg5186, tileFrame } from '../src/mapped/tile-index.js';
import { flightLead, flightTiles, makeFlyover } from '../src/world-real/flyover.js';
import { tileReach } from '../src/world-real/tile-stream.js';

/** 빌드가 압축한 층의 이름. 압축본이 더 큰 작은 층은 지도가 원본을 이어 부른다. */
function layerNamed(root, plain, size) {
  const packed = existsSync(join(root, plain + '.gz'));
  return [packed && plain + '.gz', (!packed || readFileSync(join(root, plain + '.gz')).length > size) && plain].filter(Boolean);
}

/** 조각 지도가 구역마다 읽는 파일. 지도가 부르는 이름과 같다(mapped/load-scene.js loadRegionPlaces). */
export function listFiles(root) {
  const folder = join(root, 'data');
  return (existsSync(folder) ? readdirSync(folder).sort() : []).filter(id => existsSync(join(folder, id, 'manifest.json'))).flatMap(id => {
    const { layers } = JSON.parse(readFileSync(join(folder, id, 'manifest.json')));
    return [`data/${id}/manifest.json`, ...['elevation', 'places'].flatMap(name => layerNamed(root, `data/${id}/${layers[name].file}`, layers[name].bytes))];
  });
}

/** 조각 하나를 여는 데 드는 파일의 이름. 지도가 부르는 이름과 같다(mapped/load-scene.js fetchPacked). */
export function tileFiles(root, index, buildings, id) {
  const files = [], settings = buildings?.tiles?.[id] && `buildings/tiles/${id}-${buildings.tiles[id]}.json.gz`;
  // 부품 모형은 조각의 설정을 읽은 뒤에 부르므로 앞에 둔다.
  if (settings) {
    const hashes = new Set(Object.values(JSON.parse(gunzipSync(readFileSync(join(root, settings)))).buildings).map(partsHash));
    for (const hash of hashes) if (hash && existsSync(join(root, `buildings/models/${hash}.json.gz`))) files.push(`buildings/models/${hash}.json.gz`);
  }
  for (const [name, [digest, size, key]] of Object.entries(index.tiles[id].layers)) {
    files.push(...layerNamed(root, `tiles/${id}/${name}-${key ? key + '.bin' : digest.slice(0, 12) + '.json'}`, size));
  }
  if (settings) files.push(settings);
  if (buildings?.meshes?.[id]) files.push(`buildings/meshes/${id}-${buildings.meshes[id]}.bin.gz`);
  return files;
}

/** 출발지마다 내려앉을 때 짓는 조각과, 기본 경로로 출발할 때 받는 앞길의 조각. 기본 출발지가 맨 앞이다.
 * 작전 화면은 핀을 누를 때 핀의 자리를, 길을 찾은 뒤에 길에 맞춘 자리를 준비한다. 길 자료 `net` 이 없으면 핀의 자리만 담는다. */
export function startTiles(index, net, reach = tileReach(true, { battle: true }).open) {
  const { west, north } = index.grid, region = Object.keys(index.regions)[0];
  const argos = argosPlans({ point(lon, lat) { const [east, y] = epsg5186(lon, lat); return [east - west, north - y]; } }), first = defaultOrigin(argos);
  return [first, ...argos.candidates.filter(({ id }) => id !== first.id)].map(from => {
    const snapped = net && roadOrigin(net, from.at) || from.at;
    const routes = net ? [...presetsFromStart(argos, from), { stops: [argos.final] }].map(({ stops }) => routeLegs(net, snapped, stops.map(stopToRoad))) : [];
    return [...new Set([from.at, snapped].flatMap(origin => launchTiles(index, region, { origin, defaults: { snapped, routes } }, reach)))];
  });
}

export async function packFlight(root) {
  const path = join(root, 'tiles/index.json'), index = JSON.parse(readFileSync(path)), list = join(root, 'buildings/current.json');
  const buildings = existsSync(list) ? JSON.parse(readFileSync(list)) : undefined;
  const frame = tileFrame(index, Object.keys(index.regions)[0]), flyover = makeFlyover(frame), arrivals = new Map();
  // 화면 비율마다 보이는 조각이 다르면 모두 담는다.
  for (const [width, height] of [[844, 390], [1024, 768], [1280, 720], [2560, 1080], [390, 844]]) {
    flyover.resize(width, height);
    const { ordered, first } = flightTiles(flyover, frame);
    ordered.forEach(([id, at], place) => { if (index.tiles[id]) arrivals.set(id, Math.min(arrivals.get(id) ?? Infinity, place < first || at <= flightLead ? 0 : at)); });
  }
  const flying = [...arrivals].sort((a, b) => a[1] - b[1]).map(([id]) => id), packTile = folder => {
    const pack = packer(root, folder);
    return id => pack(id, tileFiles(root, index, buildings, id), [id]);
  };
  const roads = join(root, 'navigation/roads.bin.gz'), net = existsSync(roads) ? cityGraph(await readRoads(new Response(readFileSync(roads)))) : undefined;
  const held = new Set(flying);
  /** 앞 묶음에 없는 조각만 담는다. `first` 는 먼저 받을 묶음의 수이고, 로딩에서 짓는 기본 출발지의 조각이다. */
  function landing(folder, touch) {
    const places = startTiles(index, net, tileReach(touch, { battle: true }).open), near = new Set(places[0]);
    const ids = [...new Set(places.flat())].filter(id => !held.has(id));
    for (const id of ids) held.add(id);
    return { first: ids.filter(id => near.has(id)).length, packs: ids.map(packTile(folder)) };
  }
  // 비행에서 먼저 받을 것은 첫 시야의 조각이다.
  const flight = { first: flying.filter(id => !arrivals.get(id)).length, packs: flying.map(packTile('flight')) };
  const starts = landing('starts', true), wide = landing('wide', false);
  const regions = listFiles(root), lists = { first: 0, packs: regions.length ? [packer(root, 'lists')('all', regions, [])] : [] };
  writeFileSync(path, JSON.stringify({ ...index, flight, starts, wide, lists }));
  return { flight, starts, wide, lists };
}

/** 폴더를 비우고, 파일들을 묶음 하나로 잇는 함수를 준다. 파일 하나가 바뀐 배포에서는 그 묶음의 이름만 바뀐다. */
function packer(root, folder) {
  const out = join(root, folder);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  return (name, names, tiles) => {
    const files = names.map(each => [each, readFileSync(join(root, each))]);
    const head = Buffer.from(JSON.stringify(files.map(([each, data]) => [each, data.length]))), size = Buffer.alloc(4);
    size.writeUInt32LE(head.length);
    const body = Buffer.concat([size, head, ...files.map(([, data]) => data)]);
    const file = `${folder}/${name}-${createHash('sha256').update(body).digest('hex').slice(0, 12)}.bin`;
    writeFileSync(join(root, file), body);
    return { file, bytes: body.length, tiles };
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const { first, packs } of Object.values(await packFlight(process.argv[2]))) {
  if (packs.length) console.log(packs[0].file.split('/')[0], `묶음 ${packs.length}개, 먼저 받는 것 ${first}개`, (packs.reduce((sum, { bytes }) => sum + bytes, 0) / 1e6).toFixed(1) + 'MB');
}
