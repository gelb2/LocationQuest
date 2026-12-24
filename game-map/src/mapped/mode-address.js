// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치)
import { epsg5186 } from './tile-index.js';

export const readCenter = value => {
  const pair = value?.split(',').map(Number);
  if (pair?.length !== 2 || !pair.every(Number.isFinite) || Math.abs(pair[0]) > 90 || Math.abs(pair[1]) > 180 || pair.includes(0)) return;
  return pair;
};

/** 두 도시가 쓰는 투영을 되짚어 지도 중심을 주소의 위도·경도로 적는다. */
export function centerOf(origin, [east, south]) {
  const [lon0, lat0] = origin, [x0, y0] = epsg5186(lon0, lat0);
  const latMetre = 111000, lonMetre = 111000 * Math.cos(lat0 * Math.PI / 180);
  let latitude = lat0, longitude = lon0;
  for (let i = 0; i < 5; i++) {
    const [x, y] = epsg5186(longitude, latitude);
    latitude += (y0 - south - y) / latMetre;
    longitude += (x0 + east - x) / lonMetre;
  }
  return [latitude, longitude];
}

/** 구역을 고른 주소. 앞 구역의 자리와 장소는 지운다. 남기면 다시 열 때 옛 자리가 열린다. */
export function regionAddress(current, region) {
  const query = new URLSearchParams(current);
  query.set('region', region);
  for (const key of ['at', 'spot', 'name']) query.delete(key);
  return '?' + query;
}

export function mapModeAddress(current, city, region, battle, center) {
  const query = new URLSearchParams(current);
  query.set('city', city);
  query.set('view', '3d');
  query.set('region', region);
  query.delete('operation');
  if (battle) query.set('battle', '1');
  else query.delete('battle');
  if (center) {
    query.set('at', center.map(degree => degree.toFixed(6)).join(','));
    for (const key of ['spot', 'name', 'kind', 'tiles']) query.delete(key);
  }
  return '?' + query;
}
