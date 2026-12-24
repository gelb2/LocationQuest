// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)

/** The roads, footways, car parks and buildings within reach of fixtures around the region. Shop fronts and roof details stop there too. */
export function nearRegion(data) {
  const { focus } = data.manifest;
  if (!focus) return data;
  const [west, north, east, south] = focus, within = more => ({ point: [x, z] }) => x > west - more && x < east + more && z > north - more && z < south + more;
  const inside = within(fixtureReach);
  return { ...data, mobility: { ...data.mobility, roads: data.mobility.roads.filter(inside) }, structures: { ...data.structures, buildings: data.structures.buildings.filter(within(fixtureReach + 60)) },
    street: { ...data.street, roadSurfaces: data.street.roadSurfaces.filter(inside), parkingLots: data.street.parkingLots.filter(inside) } };
}
// The street fixtures of a region reach this far beyond it. NEAR in tools/geography/collect_region.py
const fixtureReach = 330;
