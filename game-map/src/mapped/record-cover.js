// 정본: [선로](../../../design/GRAPHICS-RENDERING-CANON.md#선로)
import { coversRoad, recordsOf } from './street-records-of.js';
import { areaIndex, boxOf } from './area-index.js';
import { drain } from '../world-real/steps.js';
import { containsPoint } from './polygon-coverage.js';

const known = new WeakMap();

/**
 * The buildings that are the outline of a platform, its roof or a covered road in another register: one storey, no height in the register, and at least 60% of it
 * on such a record. street-rails.js and street-records.js draw what stands there, so the box of that building is left out. Returns their ids.
 */
export const recordedWorks = data => drain(recordedWorkSteps(data));

/** 건물 마흔 채마다 쉰다. 다 모은 목록만 자료에 붙인다. */
export function* recordedWorkSteps(data) {
  if (known.has(data)) return known.get(data);
  const works = (recordsOf(data)).filter(row => row.ring?.length > 3 && (row.role === 'station_area' || coversRoad(row))), ids = new Set();
  if (!works.length) { known.set(data, ids); return ids; }
  const at = areaIndex(works.map(row => ({ ring: row.ring, holes: row.holes ?? [] }))), boxes = works.map(row => boxOf(row));
  let looked = 0;
  for (const item of data.structures.buildings) {
    if (item.heightQuality !== 'display_estimate' || (item.floors ?? 1) > 1) continue;
    const [west, north, east, south] = boxOf(item);
    // 기록과 상자가 겹치지 않는 건물은 그 위에 있을 수 없다.
    if (!boxes.some(box => box[0] <= east && box[2] >= west && box[1] <= south && box[3] >= north)) continue;
    if (++looked % 40 === 0) yield;
    const pitch = Math.max(.8, Math.min(3, Math.max(east - west, south - north) / 12));
    let inside = 0, on = 0;
    for (let x = west + pitch / 2; x < east; x += pitch) for (let z = north + pitch / 2; z < south; z += pitch) if (Math.abs(x) < 480 && Math.abs(z) < 480 && containsPoint(item, [x, z])) { inside++; if (at(x, z)) on++; }
    if (inside && on / inside >= .6) ids.add(item.id);
  }
  known.set(data, ids);
  return ids;
}
