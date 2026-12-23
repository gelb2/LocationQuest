// 정본: [포장이 빠진 도로](../../../design/TERRAIN-DATA-CANON.md#포장이-빠진-도로)
const closed = flat => {
  const ring = [];
  for (let at = 0; at < flat.length; at += 2) ring.push([flat[at] / 10, flat[at + 1] / 10]);
  ring.push([...ring[0]]);
  return ring;
};

/** 차선은 있는데 포장 기록이 빠진 자리를 차도로 더한다. 페이지와 평면도 작업자가 함께 쓴다. */
export function withRoadPaving(data, laid) {
  if (laid?.length) data.street.roadSurfaces = [...data.street.roadSurfaces, ...laid.map(([outer, ...holes], index) => {
    const ring = closed(outer);
    return { id: 'road-paving/' + index, source: 'street_objects', role: 'road_surface', name: null, ring, holes: holes.map(closed), point: ring[0] };
  })];
  return data;
}
