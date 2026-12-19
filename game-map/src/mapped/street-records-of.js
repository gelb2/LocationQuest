// 정본: [계단·사면·터널 입구·공사장](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
const known = new WeakMap();

/** The records of a tile, each once: a tile whose layers were filled twice holds every record twice under one ID. */
export function recordsOf({ street }) {
  const rows = street?.records;
  if (!rows?.length) return [];
  if (!known.has(rows)) known.set(rows, [...new Map(rows.map(row => [row.id, row])).values()]);
  return known.get(rows);
}
