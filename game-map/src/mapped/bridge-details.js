const pointAt = (a, b, fraction) => [
  a[0] + (b[0] - a[0]) * fraction,
  a[1] + (b[1] - a[1]) * fraction,
];

export function bridgeRails(bridge) {
  const edges = bridge.ring.slice(1).map((b, index) => {
    const a = bridge.ring[index];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const railEdges = edges.filter(({ length }) => length >= Math.max(3.5, bridge.widthM * 1.16));
  return railEdges.map(({ a, b, length }) => {
    const inset = Math.min(.25 / length, .09);
    const posts = Array.from({ length: Math.max(1, Math.ceil(length / 4.5)) }, (_, index) =>
      pointAt(a, b, (2 + index * 4.5) / (length + 4)));
    return { start: pointAt(a, b, inset), end: pointAt(a, b, 1 - inset), posts };
  });
}
