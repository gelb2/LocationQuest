// 지도 위에 있는 구역은 5×5 수집 범위가 아닌 지도 분할표로 만든다.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const mapZones = JSON.parse(readFileSync(new URL('../../geodata/cities/seoul/zone-tiles.json', import.meta.url)));

export function zoneTileIds(zone, places) {
  if (Object.hasOwn(mapZones, zone)) return [...mapZones[zone]];
  // 지도에 새로 추가하는 구역만 수집 범위를 쓴다.
  const manifest = join(places, `${zone}-manifest.json`);
  if (!existsSync(manifest)) throw new Error(`구역 목록이 없습니다: ${zone}`);
  const { tiles_east: east, tiles_south: south } = JSON.parse(readFileSync(manifest)).zone;
  const ids = [];
  for (let x = east[0]; x <= east[1]; x++) for (let y = south[0]; y <= south[1]; y++) ids.push(`${x}_${y}`);
  return ids;
}
