// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// 서울의 구역마다 전투를 시작할 자리를 조각 자료에서 골라 src/battle/starts.json 에 적는다. 한강을 건너는 다리의 번호도 같이 적는다.
//   node game-map/tools/battle-starts.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { bestSpot, startSpots } from '../src/battle/start.js';
import { hanDecks, keyOf, sameBridge } from '../src/battle/han.js';
import { tileLayers, tileScene } from '../src/mapped/load-tiles.js';
import { tileFrame } from '../src/mapped/tile-index.js';
import { withRailDecks, withViaducts } from '../src/mapped/viaducts.js';

const root = new URL('../public/cities/seoul/', import.meta.url), baked = (kind, id) => { const url = new URL(`../src/world-real/${kind}/${id}.json`, import.meta.url); return existsSync(url) ? JSON.parse(readFileSync(url)) : undefined; };
const read = (path, from = root) => { const url = new URL(path, from); return JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(path + '.gz', from)))); };
const hanUrl = new URL('../src/battle/han.json', import.meta.url);
export const index = read('tiles/index.json');
const regions = JSON.parse(readFileSync(new URL('../geodata/cities/seoul/regions.json', import.meta.url)));
/** 조각 하나의 자료. 고가가 된 길은 지면에서 빠진다. `list` 와 `from` 은 다른 폴더의 목록과 자리다. */
export function sceneOf(id, list = index, from = root) {
  const data = tileScene(list, id, Object.fromEntries(tileLayers.map(name => [name, read(`tiles/${id}/${name}-${list.tiles[id].layers[name][0].slice(0, 12)}.json`, from)])));
  return withViaducts(data, withRailDecks(baked('viaducts', id), baked('rail-decks', id)));
}

/** 구역의 가운데에서 가까운 조각부터 본다. 넓은 길이 없으면 더 멀리 본다. */
export function findStarts() {
  const tiles = new Map(), spotsOf = id => { if (!tiles.has(id)) tiles.set(id, startSpots(sceneOf(id), index.grid.size / 2)); return tiles.get(id); };
  return Object.fromEntries(regions.map(({ id }) => {
    const frame = tileFrame(index, id), manifest = read(`data/${id}/manifest.json`), [west, north, east, south] = manifest.focus ?? manifest.bounds, x = (west + east) / 2, z = (north + south) / 2;
    for (const reach of [600, 1500, 3000]) {
      const best = bestSpot(frame.around(x, z, reach).flatMap(({ id: tile }) => { const [ox, oz] = frame.middle(tile); return spotsOf(tile).map(spot => ({ ...spot, at: [spot.at[0] + ox, spot.at[1] + oz], away: Math.hypot(spot.at[0] + ox - x, spot.at[1] + oz - z) })); }).filter(spot => spot.away < reach));
      if (best) return [id, { at: best.at.map(v => +v.toFixed(1)), yaw: +best.yaw.toFixed(3), widthM: best.widthM, road: best.road }];
    }
    throw new Error(id + ' 에서 시작할 길을 찾지 못했다');
  }));
}
/** 한강 물에 걸친 다리와 고가의 번호, 그리고 그 이웃 조각에서 이름이 같은 접속교의 번호. */
export function findHan() {
  // 둔치를 물 면에서 뺀 뒤로 둔치 위의 상판은 강과 겹치지 않는다. 한 다리가 둔치에서만 끊어지지 않게, 이미 적힌 상판은 조각에 남아 있는 한 그대로 둔다.
  const listed = new Set(JSON.parse(readFileSync(hanUrl))), kept = [];
  const found = new Map(Object.keys(index.tiles).map(id => {
    const data = sceneOf(id);
    kept.push(...[...data.viaducts?.strips ?? [], ...data.mobility.bridges].map(keyOf).filter(key => listed.has(key)));
    return [id, hanDecks(data)];
  }).filter(([, list]) => list.length)), all = [...found.values()].flat(), names = new Set(all.map(({ name }) => name).filter(name => name?.length > 2 && name.endsWith('교')));
  const beside = new Set([...found.keys()].flatMap(id => { const [col, row] = id.split('_').map(Number); return [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => `${col + a}_${row + b}`)); }).filter(id => index.tiles[id]));
  return [...new Set([...all.map(({ id }) => id), ...[...beside].flatMap(id => sameBridge(sceneOf(id), names)), ...kept])].sort();
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const line = value => JSON.stringify(value);
  const startsUrl = new URL('../src/battle/starts.json', import.meta.url);
  const presets = JSON.parse(readFileSync(startsUrl)), han = findHan();
  const starts = { ...findStarts(), ...Object.fromEntries(['songjeong', 'taejeon', 'chowol', 'gonjiam'].map(id => [id, presets[id]])) };
  writeFileSync(startsUrl, '{\n' + Object.entries(starts).map(([id, spot]) => `  ${line(id)}: ${line(spot)}`).join(',\n') + '\n}\n');
  writeFileSync(hanUrl, line(han) + '\n');
  console.log(starts, han.length);
}
