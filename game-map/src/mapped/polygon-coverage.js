function insideRing(x, z, ring) {
  let inside = false;
  for (let i = 1, a = ring[0]; i < ring.length; i++) {
    const b = ring[i], az = a[1], bz = b[1];
    if ((az > z) !== (bz > z) && x < a[0] + (b[0] - a[0]) * (z - az) / (bz - az)) inside = !inside;
    a = b;
  }
  return inside;
}

export const containsPoint = (shape, point) => containsAt(shape, point[0], point[1]);

/** `containsPoint` 와 같다. 점을 배열로 만들지 않고 묻는다. */
export function containsAt({ ring, holes }, x, z) {
  if (!insideRing(x, z, ring)) return false;
  for (let i = 0; i < holes.length; i++) if (insideRing(x, z, holes[i])) return false;
  return true;
}
