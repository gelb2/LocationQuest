// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 횡단보도, 과속방지턱, 주차칸의 칠. 조각은 차선과 한 메시로 묶고(roads.js), 구역 하나를 연 지도는 거리 물건과 함께 짓는다.
import { areaIndex } from '../mapped/area-index.js';
import { parkingBays } from '../mapped/parking.js';

/** Road paint floats this far above the ground it is sprayed on. */
export const paintLift = .05;

/** Where paint of the lane survey lies on a footway. The two surveys differ by up to a metre, so a lane line can run along inside the kerb. */
const footways = new WeakMap();
export function footwayPaint({ roadSurfaces = [], crosswalks = [] }) {
  // The near parts of a tile are made square by square from the same surfaces.
  if (footways.has(roadSurfaces)) return footways.get(roadSurfaces);
  const footway = areaIndex(roadSurfaces.filter(({ role }) => role === 'sidewalk')), street = areaIndex([...roadSurfaces.filter(({ role }) => role !== 'sidewalk'), ...crosswalks.filter(row => !row.unpainted)]);
  const off = (x, z) => Boolean(footway(x, z)) && !street(x, z);
  footways.set(roadSurfaces, off);
  return off;
}

function quad(batch, ground, [x, z], [ax, az], along, across) {
  const at = (u, v) => {
    const px = x + ax * u - az * v, pz = z + az * u + ax * v;
    return [px, ground(px, pz) + paintLift, pz];
  };
  const a = at(-along / 2, -across / 2), b = at(along / 2, -across / 2), c = at(along / 2, across / 2), d = at(-along / 2, across / 2), heights = [a, b, c, d].map(corner => corner[1]);
  // Paint does not bridge the edge of a bank.
  if (Math.max(...heights) - Math.min(...heights) > 1.2) return;
  batch.triangle(a, c, b);
  batch.triangle(a, d, c);
  batch.edges([-1, 1, 1, -1, -1, 1], ax, az, along);
}

function zebra(batch, ground, { center, axis, lengthM, widthM }) {
  if (!axis || lengthM < 1.5) return;
  for (let offset = -lengthM / 2 + .25; offset + .45 <= lengthM / 2; offset += .95) {
    const middle = offset + .22;
    quad(batch, ground, [center[0] + axis[0] * middle, center[1] + axis[1] * middle], axis, .46, widthM * .94);
  }
}

/** 횡단보도의 줄무늬와 과속방지턱의 두 색. */
export function* crossingPaint(white, yellow, street, ground) {
  for (const crossing of street.crosswalks) if (!crossing.unpainted) zebra(white, ground, crossing);
  yield;
  const off = street.humps.length ? footwayPaint(street) : undefined;
  for (const hump of street.humps) {
    // A raised crossing is already painted as a crosswalk.
    if (!hump.axis || street.crosswalks.some(({ center, unpainted }) => center && !unpainted && Math.hypot(center[0] - hump.center[0], center[1] - hump.center[1]) < 7)) continue;
    for (let offset = -hump.lengthM / 2 + .3, index = 0; offset < hump.lengthM / 2; offset += .6, index++) {
      const at = [hump.center[0] + hump.axis[0] * offset, hump.center[1] + hump.axis[1] * offset];
      if (!off(...at)) quad(index % 2 ? white : yellow, ground, at, hump.axis, .58, Math.min(3.6, hump.widthM));
    }
  }
}

/** 주차칸 하나의 양쪽 선. */
export function bayPaint(batch, ground, { point: [x, z], axis: [ax, az] }) {
  for (const edge of [-1.3, 1.3]) {
    const corner = (du, dv) => {
      const px = x + ax * (edge + du) - az * dv, pz = z + az * (edge + du) + ax * dv;
      return [px, ground(px, pz) + paintLift, pz];
    };
    const [a, b, c, d] = [corner(-.06, -2.5), corner(.06, -2.5), corner(.06, 2.5), corner(-.06, 2.5)];
    batch.triangle(a, c, b);
    batch.triangle(a, d, c);
    batch.edges([-1, 1, 1, -1, -1, 1], ax, az, .12);
  }
}
/** 자료에 있는 모든 주차칸의 선. 칸을 비우는지는 차에만 쓰여 간격은 아무 값이나 같다. */
export function lotPaint(batch, data, ground) { for (const bay of parkingBays(data, 5)) bayPaint(batch, ground, bay); }
