// 대조표(facts)의 채택값에서 기준값을 만든다. 검증은 이 값을 바꾸지 못한다(설계 20절 1번).
// 21.3: 브이월드에 값이 있는데(0이 아님) 채택 출처가 브이월드가 아니고 같은 필지의 다른 도형 예외도 아니면, 그 건물은 검증 전에 facts로 돌려보낸다.

const ROOF = { flat: 'flat', gabled: 'gable', hipped: 'hip', dome: 'dome', gable: 'gable', hip: 'hip', shed: 'shed', mansard: 'mansard', pyramid: 'pyramid', hanok: 'hanok' };

/** 21.3의 예외: 같은 필지의 본동이 아닌 도형이라 본동 값을 받지 않은 경우. facts가 거절 이유로 적는다. */
const parcelException = reason => typeof reason === 'string' && ((reason.startsWith('other_building_on_parcel') && reason.includes('본동이 아니라')) || reason.startsWith('replaced_by_newer_register'));   // 21.3 예외와 21.7(헐린 건물을 더 늦은 대장으로 채움)

export function vworldGate(entry) {
  const problems = [];
  for (const field of ['floors', 'height', 'outline']) {
    const e = entry[field];
    if (!e?.seen) continue;
    const v = e.seen.find(s => s[0] === 'v' && s[1] !== null && s[1] !== undefined && s[1] !== 0 && s[1] !== '');
    if (!v) continue;
    if (field === 'outline') {
      // 윤곽은 넓이 4㎡ 미만이거나 스스로 교차할 때만 브이월드를 버릴 수 있다(4.3).
      if (e.use !== 'v' && !/^under_4m2|intersect/.test(v[3] ?? '')) problems.push({ field, from: e.use, seen: v, reason: v[3] ?? null });
      continue;
    }
    if (e.from === 'v') continue;
    if (parcelException(v[3])) continue;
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
