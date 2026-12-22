// 정본: [계단·사면·터널 입구·공사장](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
const known = new WeakMap();

/** 방음터널은 지상의 길을 덮는다. 높이는 산 터널에도 적혀 있어 이름으로 가른다. */
export const coversRoad = row => row.role === 'tunnel_area' && /방음/.test(row.attrs?.NAME ?? '');

/** The records of a tile, each once: a tile whose layers were filled twice holds every record twice under one ID. */
export function recordsOf({ street }) {
  const rows = street?.records;
  if (!rows?.length) return [];
  if (!known.has(rows)) known.set(rows, [...new Map(rows.map(row => [row.id, row])).values()]);
  return known.get(rows);
}
