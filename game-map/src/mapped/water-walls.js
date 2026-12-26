// 정본: [하천의 벽](../../../design/TERRAIN-DATA-CANON.md#하천의-벽)
import { areaIndex, boxIndex } from './area-index.js';
import { shoreline } from './shoreline.js';

// 옹벽(수치지도·국가 자료·OSM)과 제방·호안. street.fences 에 이 두 역할로 온다.
export const recordedRoles = new Set(['retaining_wall', 'revetment']);
// 물길 선에 5m를 붙인 개울의 물가와 벽 기록은 이만큼 어긋나도 같은 물가다. 30도 넘게 틀어진 선은 가로지르는 다른 벽이다.
const reach = 4, aligned = Math.cos(Math.PI / 6);
// 물가 선에서 이만큼 안쪽부터 물 면 안이다. 담장 두께의 절반(17cm)보다 넓다.
const shoreBand = .3, sample = .5;

function distance(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = dx * dx + dz * dz;
  const part = length ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0;
  return Math.hypot(x - a[0] - dx * part, z - a[1] - dz * part);
}

const boxed = (a, b, around, ...rest) => [Math.min(a[0], b[0]) - around, Math.min(a[1], b[1]) - around, Math.max(a[0], b[0]) + around, Math.max(a[1], b[1]) + around, a, b, ...rest];

/** Whether a length of bank from `a` to `b` has a retaining wall or an embankment recorded along it. */
export function recordedBank(fences) {
  const near = boxIndex(fences.filter(row => recordedRoles.has(row.role)).flatMap(row => row.path.slice(1).map((end, index) => boxed(row.path[index], end, reach))));
  return (a, b) => {
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    return near(x, z).some(([, , , , p, q]) => distance(x, z, p, q) <= reach && Math.abs((q[0] - p[0]) * dx + (q[1] - p[1]) * dz) >= aligned * length * Math.hypot(q[0] - p[0], q[1] - p[1]));
  };
}

// 제방·호안의 돌은 물가에서 이만큼 안에 놓인다. 더 먼 기록은 둔치 위의 둑 선이라 돌을 깔면 땅에 흰 줄이 선다.
const stoneReach = 6;

/** Whether a point lies in the water or within `stoneReach` of its shore. */
export function atWater(water, bounds) {
  let wet, shore;
  return (x, z) => {
    wet ??= areaIndex(water);
    shore ??= boxIndex(shoreline(water, bounds).map(({ a, b }) => boxed(a, b, stoneReach)));
    return Boolean(wet(x, z)) || shore(x, z).some(([, , , , a, b]) => distance(x, z, a, b) < stoneReach);
  };
}

/** Whether the straight length from (ax, az) to (bx, bz) stands wholly inside the water, clear of its shore. */
export function sunkIn(water, bounds) {
  let wet, shore;
  return (ax, az, bx, bz) => {
    wet ??= areaIndex(water);
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / sample));
    for (let step = 0; step <= steps; step++) {
      const x = ax + (bx - ax) * step / steps, z = az + (bz - az) * step / steps;
      if (!wet(x, z)) return false;
      shore ??= boxIndex(shoreline(water, bounds).map(({ a, b }) => boxed(a, b, shoreBand)));
      if (shore(x, z).some(([, , , , a, b]) => distance(x, z, a, b) < shoreBand)) return false;
    }
    return true;
  };
}
