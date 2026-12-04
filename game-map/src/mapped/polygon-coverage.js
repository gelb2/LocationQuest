function insideRing(x, z, ring) {
  let inside = false;
  for (let i = 1, a = ring[0]; i < ring.length; i++) {
    const b = ring[i], az = a[1], bz = b[1];
    if ((az > z) !== (bz > z) && x < a[0] + (b[0] - a[0]) * (z - az) / (bz - az)) inside = !inside;
    a = b;
  }
  return inside;
}

export function containsPoint(shape, point) {
  return insideRing(point[0], point[1], shape.ring) && !shape.holes.some(hole => insideRing(point[0], point[1], hole));
}
