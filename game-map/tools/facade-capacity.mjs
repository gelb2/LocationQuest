// 서울 벽에 붙은 물건이 한 번에 가장 많이 담길 수 있는 수를 세어 src/world-real/facade-capacity.json에 쓴다.
//   node game-map/tools/facade-capacity.mjs          모든 조각을 세고 파일을 쓴다(혼자 도는 맥에서 2~3분)
// 건물 조각·건물 설정·벽 물건 코드를 바꾸면 다시 돌린다. 바꾸고 돌리지 않으면 facade-capacity.test.js가 실패한다.
// 정본: [거리별로 그리는 것](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { areaIndex } from '../src/mapped/area-index.js';
import { applyBuildingSettings } from '../src/mapped/building-settings.js';
import { tileLayers, tileScene } from '../src/mapped/load-tiles.js';
import { facadePropSteps, facadeReach, propStride, streetIndex } from '../src/world-real/facade-props.js';
import { pilotisItems } from '../src/world-real/factory/pilotis.js';
import { drain } from '../src/world-real/steps.js';

const site = new URL('../public/cities/seoul/', import.meta.url), coarse = 40, fine = 5;
const read = url => { const bytes = readFileSync(url); return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes); };
export const readSite = () => ({ index: read(new URL('tiles/index.json', site)), settings: read(new URL('buildings/current.json', site)).tiles });

/** 개수를 정하는 자료의 지문: 조각마다 건물·길 레이어와 건물 설정의 이름. */
export const facadeSource = ({ index, settings } = readSite()) => createHash('sha256').update(JSON.stringify(Object.keys(index.tiles).sort()
  .map(id => [id, ...['structures', 'mobility', 'street'].map(name => index.tiles[id].layers[name]?.[0]), settings[id]]))).digest('hex').slice(0, 16);

/** 조각 하나의 물건을 지도와 같은 순서로 놓고 자리(동, 남)를 서울 격자의 미터로 낸다. 가게 정면에 가려 빠지는 것과 모형이 대신하는 건물은 빼지 않은 상한이다. */
export function tilePlaces(id, { index, settings } = readSite()) {
  const folder = new URL(`tiles/${id}/`, site), files = readdirSync(folder), layers = {};
  for (const name of tileLayers) layers[name] = read(new URL(files.find(file => file.startsWith(`${name}-${index.tiles[id].layers[name][0].slice(0, 12)}`)), folder));
  const data = tileScene(index, id, layers), { buildings } = data.structures;
  if (settings[id]) applyBuildingSettings(data, read(new URL(`buildings/tiles/${id}-${settings[id]}.json.gz`, site)).buildings);
  const lists = drain(facadePropSteps(pilotisItems(buildings), new Set(), () => false, { ground: () => -Infinity, built: areaIndex(buildings), street: streetIndex(data) }));
  const [east, south] = id.split('_').map(part => part * index.grid.size), places = {};
  for (const kind in lists) {
    const list = lists[kind], out = places[kind] = new Float32Array(list.length / propStride * 2);
    for (let at = 0, to = 0; at < list.length; at += propStride) { out[to++] = list[at] + east; out[to++] = list[at + 2] + south; }
  }
  return places;
}

/** (x, z)에서 `reach` 안에 드는 수. 지도가 묶을 때와 같은 거리 셈이다(facade-props.js의 fill). */
export function countAround(lists, x, z, reach) {
  let count = 0;
  for (const list of lists) for (let at = 0; at < list.length; at += 2) if (Math.hypot(list[at] - x, list[at + 1] - z) <= reach) count++;
  return count;
}

/**
 * 원 안에 가장 많이 드는 자리와 그 수. 40m 칸, 5m 칸, 1m 점으로 좁힌다. 칸마다 그 안 어느 자리에서도 넘을 수 없는 수를 먼저 구해, 지금 최댓값보다 작은 칸은 건너뛴다.
 * 1m 점에서는 반지름을 0.71m(점 사이 대각선의 반) 넓혀 센다. 점과 점 사이 어디에 서도 `count`를 넘지 않는다.
 */
export function busiest(lists, reach) {
  const cells = new Map(), name = (a, b) => (a + 4096) * 8192 + b + 4096, best = { count: 0, at: [0, 0] };
  for (const list of lists) for (let at = 0; at < list.length; at += 2) {
    const id = name(Math.floor(list[at] / coarse), Math.floor(list[at + 1] / coarse));
    let held = cells.get(id);
    if (!held) cells.set(id, held = []);
    held.push(list[at], list[at + 1]);
  }
  const wide = reach + Math.SQRT1_2, steps = Math.ceil(wide / coarse), ring = [], gap = step => Math.max(0, Math.abs(step) - 1) * coarse;
  for (let a = -steps; a <= steps; a++) for (let b = -steps; b <= steps; b++) if (Math.hypot(gap(a), gap(b)) <= wide) ring.push([a, b]);
  // 물건이 없는 칸(길 한가운데)도 가운데가 될 수 있다: 물건이 있는 칸이 닿는 모든 칸에 더한다.
  const bounds = new Map();
  for (const [id, held] of cells) for (const [a, b] of ring) bounds.set(id + a * 8192 + b, (bounds.get(id + a * 8192 + b) ?? 0) + held.length / 2);
  for (const [id, bound] of [...bounds].sort((one, two) => two[1] - one[1])) {
    if (bound <= best.count) break;
    const west = (Math.floor(id / 8192) - 4096) * coarse, north = (id % 8192 - 4096) * coarse, near = ring.map(([a, b]) => cells.get(id + a * 8192 + b)).filter(Boolean);
    for (let i = 0; i < coarse; i += fine) for (let j = 0; j < coarse; j += fine) {
      if (countAround(near, west + i + fine / 2, north + j + fine / 2, reach + fine * Math.SQRT1_2) <= best.count) continue;
      for (let u = .5; u < fine; u++) for (let v = .5; v < fine; v++) {
        const at = [west + i + u, north + j + v], count = countAround(near, ...at, wide);
        if (count > best.count) Object.assign(best, { count, at });
      }
    }
  }
  return best;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const from = readSite(), all = Object.fromEntries(Object.keys(facadeReach).map(kind => [kind, []])), ids = Object.keys(from.index.tiles);
  for (const [n, id] of ids.entries()) {
    const places = tilePlaces(id, from);
    for (const kind in places) if (places[kind].length) all[kind].push(places[kind]);
    if (n % 100 === 99) console.error(`${n + 1}/${ids.length}`);
  }
  const capacity = {}, peaks = {};
  for (const [kind, reach] of Object.entries(facadeReach)) {
    const { count, at } = busiest(all[kind], reach);
    capacity[kind] = Math.ceil(count / 8) * 8;
    peaks[kind] = { count, at };
    console.error(kind, count, at.join());
  }
  writeFileSync(new URL('../src/world-real/facade-capacity.json', import.meta.url), JSON.stringify({ v: 1, source: facadeSource(from), capacity, peaks }, null, 1) + '\n');
  console.log(JSON.stringify({ tiles: ids.length, capacity, peaks }));
}
