// 정본: [지도 코스 조절](../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 운영 화면이 세 길의 거리를 재는 표. 떠나는 자리마다 다음 장소까지의 거리와 그곳에서 떠날 자리를 src/shared/argos-course/legs.json 에 적는다.
// 반경만 지나는 장소는 어느 쪽에서 왔는지에 따라 떠나는 자리가 다르다. 게임과 같은 함수로 갈 수 있는 자리를 모두 찾는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import places from '../src/battle/argos-places.json' with { type: 'json' };
import { sillim } from '../src/battle/argos-order.js';
import { decodeRoads } from '../src/battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from '../src/battle/navigation-graph.js';
import { stopToRoad } from '../src/battle/operation-plan.js';
import { epsg5186 } from '../src/mapped/tile-index.js';

export const legsFile = new URL('../../src/shared/argos-course/legs.json', import.meta.url);

/** 서울 도로망과, 그 좌표로 옮긴 장소. */
export function argosRoads() {
  const roads = decodeRoads(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url)))), [west, north] = roads.grid;
  const stops = places.map(place => {
    const [x, y] = epsg5186(place.coords.lng, place.coords.lat);
    return { ...place, at: [x - west, north - y] };
  });
  return { net: cityGraph(roads), stops };
}

/** 앞쪽 줄은 장소에서 출발할 때의 자리다. 줄마다 `[장소, { 다음 장소: [미터, 그곳에서 떠날 줄] }]`. 신림동에서는 떠나지 않는다. */
export function argosLegs({ net, stops }) {
  const rows = [], known = new Map();
  function rowOf(id, at) {
    const key = id + ':' + at;
    if (!known.has(key)) { known.set(key, rows.length); rows.push({ id, at, to: {} }); }
    return known.get(key);
  }
  for (const { id, at } of stops) if (id !== sillim) rowOf(id, roadOrigin(net, at));
  for (const row of rows) for (const stop of stops) {
    if (row.id === sillim || stop.id === row.id) continue;
    const { paths: [path], metres } = routeLegs(net, row.at, [stopToRoad(stop)]);
    if (metres === null) throw new Error(`${row.id}에서 ${stop.id}까지 길이 이어지지 않습니다.`);
    row.to[stop.id] = [Math.round(metres * 10) / 10, rowOf(stop.id, path.at(-1) ?? row.at)];
  }
  return rows.map(({ id, to }) => [id, to]);
}

export const legsText = rows => '[\n' + rows.map(row => JSON.stringify(row)).join(',\n') + '\n]\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(legsFile, legsText(argosLegs(argosRoads())));
