// 정본: [선로](../../../design/GRAPHICS-RENDERING-CANON.md#선로)
import { recordsOf } from './street-records-of.js';
import { areaIndex } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';

const known = new WeakMap();

/**
 * The buildings that are the outline of a platform, its roof or a covered road in another register: one storey, no height in the register, and at least 60% of it
 * on such a record. street-rails.js and street-records.js draw what stands there, so the box of that building is left out. Returns their ids.
 */
export function recordedWorks(data) {
  if (known.has(data)) return known.get(data);
  const works = (recordsOf(data)).filter(row => row.ring?.length > 3 && (row.role === 'station_area' || row.role === 'tunnel_area' && Number(row.attrs?.HEIG) > 0)), ids = new Set();
  known.set(data, ids);
  if (!works.length) return ids;
  const at = areaIndex(works.map(row => ({ ring: row.ring, holes: row.holes ?? [] })));
  for (const item of data.structures.buildings) {
    if (item.heightQuality !== 'display_estimate' || (item.floors ?? 1) > 1) continue;
    const xs = item.ring.map(([x]) => x), zs = item.ring.map(([, z]) => z), [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], pitch = Math.max(.8, Math.min(3, Math.max(east - west, south - north) / 12));
    let inside = 0, on = 0;
    for (let x = west + pitch / 2; x < east; x += pitch) for (let z = north + pitch / 2; z < south; z += pitch) if (Math.abs(x) < 480 && Math.abs(z) < 480 && containsPoint(item, [x, z])) { inside++; if (at(x, z)) on++; }
    if (inside && on / inside >= .6) ids.add(item.id);
  }
  return ids;
}
