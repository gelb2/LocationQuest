// 대조표(facts)의 채택값에서 기준값을 만든다. 검증은 이 값을 바꾸지 못한다(설계 20절 1번).
// 브이월드에 값이 있으면 같은 필지에서도 도형마다 실제 값과 출처를 함께 대조한다.

import { readFileSync } from 'node:fs';
import { MAX_FLOORS, MAX_HEIGHT_M, MIN_HEIGHT_M } from '../../../../src/shared/buildings/contract.mjs';

const ROOF = { flat: 'flat', gabled: 'gable', hipped: 'hip', dome: 'dome', gable: 'gable', hip: 'hip', shed: 'shed', mansard: 'mansard', pyramid: 'pyramid', hanok: 'hanok' };

const LIMITS = JSON.parse(readFileSync(new URL('../facts/thresholds.json', import.meta.url)));
/** 5층 이상인데 층당 2m가 안 되는 짝: 한 건물의 값일 수 없다(facts/rules.py squashed). */
const squashed = (height, floors) => height > 0 && floors >= LIMITS.squashed_floors && height / floors < LIMITS.squashed_storey_m;

export function vworldGate(entry) {
  const problems = [], raw = field => entry[field]?.seen?.find?.(r => r[0] === 'v')?.[1];
  // 이유 글자가 아니라 브이월드 원본 값으로 판정한다. 채택한 짝도 다시 걸리면 예외로 치지 않는다.
  const impossible = squashed(raw('height'), raw('floors')) && !squashed(entry.height.use, entry.floors.use);
  let sourceRow;
  for (const field of ['floors', 'height', 'outline']) {
    const e = entry[field];
    const rows = Array.isArray(e?.seen) ? e.seen.filter(r => Array.isArray(r) && r[0] === 'v') : [];
    if (entry.x?.kind === 'gis_buildings' && (rows.length !== 1 || !/^row\d+$/u.test(rows[0][2]) ||
        !Number.isFinite(rows[0][1]) || (field === 'floors' && !Number.isInteger(rows[0][1])))) {
      problems.push({ field, from: e?.from, reason: 'missing_or_invalid_vworld_row' });
      continue;
    }
    if (!rows.length) continue;
    if (entry.x?.kind === 'gis_buildings') {
      sourceRow ??= rows[0][2];
      if (rows[0][2] !== sourceRow) {
        problems.push({ field, from: e.from, reason: 'different_vworld_row' });
        continue;
      }
    }
    const v = rows.find(s => s[1] > 0);
    if (!v) {
      if (e.from === 'v') problems.push({ field, from: e.from, reason: 'empty_vworld_value' });
      continue;
    }
    if (field === 'outline') {
      // 윤곽은 넓이 4㎡ 미만이거나 스스로 교차할 때만 브이월드를 버릴 수 있다(4.3).
      if (e.use !== 'v' && !/^(?:under_4m2|intersect)/u.test(v[3] ?? '')) problems.push({ field, from: e.use, seen: v, reason: v[3] ?? null });
      continue;
    }
    if (impossible && e.from !== 'v') continue;
    if (e.from === 'v' && e.use === v[1]) {
      if (field === 'height' && (e.use < MIN_HEIGHT_M || e.use > MAX_HEIGHT_M) || field === 'floors' && e.use > MAX_FLOORS)
        problems.push({ field, from: e.from, seen: v, reason: 'vworld_outside_settings_range' });
      continue;
    }
    problems.push({ field, from: e.from, seen: v, reason: v[3] ?? null });
  }
  return problems;
}

/** 건물 하나의 기준값. */
export function expectedOf(entry, settings) {
  const rings = (entry.x?.ring ?? []).filter(r => Array.isArray(r) && r.length >= 4);
  const holes = (entry.x?.holes ?? []).map(h => (Array.isArray(h) ? h.filter(r => r.length >= 4) : []));
  const adoptedRoof = entry.roof?.use ? ROOF[entry.roof.use] ?? null : null;
  const settingsRoof = settings?.roof?.shape ?? null;
  const e = entry.entrance?.use;
  return {
    floors: { want: entry.floors?.use ?? null, from: entry.floors?.from ?? null },
    height: { want: entry.height?.use ?? null, from: entry.height?.from ?? null },
    rings, holes, ringFrom: entry.outline?.use ?? null,
    roof: adoptedRoof ? { want: adoptedRoof, basis: 'facts', from: entry.roof.from } : { want: settingsRoof, basis: 'settings', from: null },
    entrance: e?.point ? { point: e.point, wall: e.wall ?? null, from: entry.entrance.from, data: ['e', 'o'].includes(entry.entrance.from) } : null,
    searching: [...['floors', 'height'].filter(f => entry[f]?.state === '찾는 중' || ['F', 'H', 'x'].includes(entry[f]?.from)), ...(entry.roof?.use ? [] : ['roof'])],
  };
}
