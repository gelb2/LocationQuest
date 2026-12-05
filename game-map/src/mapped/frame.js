/** Centre, direction and half sizes of the rectangle along the longest side of an outline. */
export function frameOf(ring) {
  const [a, b] = ring.slice(1).map((end, index) => [ring[index], end]).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0];
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
  const along = ring.map(([x, z]) => x * u[0] + z * u[1]), across = ring.map(([x, z]) => z * u[0] - x * u[1]);
  const [low, high, near, far] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  const middle = (low + high) / 2, side = (near + far) / 2;
  const frame = { x: middle * u[0] - side * u[1], z: middle * u[1] + side * u[0], u, long: (high - low) / 2, wide: (far - near) / 2 };
  return frame.long >= frame.wide ? frame : { ...frame, u: [-u[1], u[0]], long: frame.wide, wide: frame.long };
}
