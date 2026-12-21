import districts from './districts.json' with { type: 'json' };
import { areaIndex } from '../../mapped/area-index.js';

export function argosDistrict(frame) {
  const [originX, originZ] = frame.point(127, 38);
  const local = ring => ring.map(([east, north]) => [east - 200000 + originX, 600000 - north + originZ]);
  const at = areaIndex(Object.entries(districts).flatMap(([name, polygons]) =>
    polygons.map(([ring, ...holes]) => ({ name, ring: local(ring), holes: holes.map(local) }))));
  return (x, z) => at(x, z)?.name;
}

/** 지도와 같은 정방향 투영으로 시작점의 위도·경도를 되찾는다. */
export function startCoordinates(frame, x, z) {
  let lng = 127, lat = 38;
  for (let i = 0; i < 5; i++) {
    const [px, pz] = frame.point(lng, lat);
    lng += (x - px) / (111320 * Math.cos(lat * Math.PI / 180));
    lat -= (z - pz) / 111000;
  }
  return [lat.toFixed(5), lng.toFixed(5)];
}
