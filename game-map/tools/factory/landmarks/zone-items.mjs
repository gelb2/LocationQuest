// 정본: [청량리 구역 건물 · 명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
// 지도 구역에 든 명소. 명단의 구역 이름은 지도의 구역과 다른 곳을 가리킬 때가 있어(명단의 namsan은 동대문디자인플라자 둘레다) 자리로 고른다.
import { existsSync, readFileSync } from 'node:fs';
import { epsg5186 } from '../../../src/mapped/tile-index.js';

const file = new URL('../../../geodata/cities/seoul/zone-tiles.json', import.meta.url), zones = existsSync(file) ? JSON.parse(readFileSync(file)) : {};
/** 경위도가 든 조각(EPSG:5186, 960m). 파이썬 쪽은 common.py의 tile_of다. */
export const tileAt = (lon, lat) => { const [east, north] = epsg5186(lon, lat); return `${Math.floor((east - 210240) / 960)}_${Math.floor((551040 - north) / 960)}`; };
/** 명단의 줄이 이 구역의 것인지 보는 함수. 좌표가 없는 명소와 지도에 아직 없는 구역은 명단의 구역 이름을 따른다. */
export function inZone(zone) {
  const mine = new Set(zones[zone] ?? []), held = new Set(Object.values(zones).flat());
  return item => { const tile = Number.isFinite(item.lat) && Number.isFinite(item.lon) ? tileAt(item.lon, item.lat) : null; return tile && held.has(tile) ? mine.has(tile) : item.zone === zone; };
}
