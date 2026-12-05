// 정본: [구역](../../../design/RENDERING-STRATEGY-CANON.md#구역)
/** Metres around a region whose features open with it. KEEP in tools/geography/build_scene.py */
export const keep = 60;

/** Whether a point belongs to the part of the scene that opens with the region. Without surroundings everything does. */
export function opensWithRegion({ manifest: { focus } }) {
  if (!focus) return () => true;
  const [west, north, east, south] = focus;
  return (x, z) => x > west - keep && x < east + keep && z > north - keep && z < south + keep;
}
