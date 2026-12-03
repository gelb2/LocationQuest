import { containsPoint } from './polygon-coverage.js';

export const railTop = 1.155;
export const deckThickness = .82;

const pointAt = (a, b, fraction) => [
  a[0] + (b[0] - a[0]) * fraction,
  a[1] + (b[1] - a[1]) * fraction,
];

export function bridgeRails(bridge, water = []) {
  const edges = bridge.ring.slice(1).map((b, index) => {
    const a = bridge.ring[index];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const longest = Math.max(...edges.map(edge => edge.length));
  const eligible = edges.filter(edge => edge.length >= Math.max(2.5, longest * .18));
  const crossing = eligible.filter(({ a, b }) => [.17, .36, .5, .64, .83].some(fraction =>
    water.some(body => containsPoint(body, pointAt(a, b, fraction))),
  ));
  const threshold = Math.max(3.5, Math.min(bridge.widthM * 1.16, longest * .7));
  const railEdges = crossing.length ? crossing : eligible.filter(({ length }) => length >= threshold);
  return railEdges.map(({ a, b, length }) => {
    const inset = Math.min(.25 / length, .09);
    const posts = Array.from({ length: Math.max(1, Math.ceil(length / 4.5)) }, (_, index) =>
      pointAt(a, b, (2 + index * 4.5) / (length + 4)));
    return { start: pointAt(a, b, inset), end: pointAt(a, b, 1 - inset), posts, normal: [(b[1]-a[1])/length, (a[0]-b[0])/length] };
  });
}
