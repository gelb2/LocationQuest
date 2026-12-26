const pointKey = point => point.join(',');
// The cut follows the source's longitude and latitude, which lean up to 6 m off the local axes across a region and its surroundings.
const leaning = 7;

/** The edges of `polygons` that are their shore. An edge within `slack` of the same side of `bounds` is where the data was cut, not a shore. */
export function shoreline(polygons, bounds, slack = leaning) {
  const edges = new Map();
  for (const polygon of polygons) {
    for (const [ringIndex, ring] of [polygon.ring, ...polygon.holes].entries()) {
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i];
        const key = pointKey(a) + '|' + pointKey(b);
        const reverse = pointKey(b) + '|' + pointKey(a);
        if (edges.delete(reverse)) continue;
        if (bounds && onClippedBorder(a, b, bounds, slack)) continue;
        edges.set(key, { a, b, id: polygon.id + ':' + ringIndex + ':' + i });
      }
    }
  }
  return [...edges.values()];
}

function onClippedBorder(a, b, bounds, slack) {
  return bounds.some((edge, index) => {
    const axis = index % 2;
    return Math.abs(a[axis] - edge) < slack && Math.abs(b[axis] - edge) < slack;
  });
}
