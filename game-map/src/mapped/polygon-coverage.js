function insideRing([x, z], ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function containsPoint(shape, point) {
  return insideRing(point, shape.ring) && !shape.holes.some(hole => insideRing(point, hole));
}
