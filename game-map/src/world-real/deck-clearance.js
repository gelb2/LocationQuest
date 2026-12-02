import { containsPoint } from '../mapped/polygon-coverage.js';
import { deckThickness } from '../mapped/bridge-details.js';

const fullClearance = 2.25;
const influence = 6;
export const bikeLift = .64;

const clamp = value => Math.max(0, Math.min(1, value));

function edgeDistance([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az;
  const length = dx * dx + dz * dz;
  const part = length ? clamp(((x - ax) * dx + (z - az) * dz) / length) : 0;
  return Math.hypot(x - ax - part * dx, z - az - part * dz);
}

export function deckClearance(deck, water, ground) {
  const xs = deck.ring.map(point => point[0]);
  const zs = deck.ring.map(point => point[1]);
  const box = [Math.min(...xs) - influence, Math.min(...zs) - influence,
    Math.max(...xs) + influence, Math.max(...zs) + influence];
  const ceiling = deck.deckY - deckThickness - bikeLift - .14;
  const edges = [deck.ring, ...deck.holes].flatMap(ring =>
    ring.slice(1).map((end, i) => [ring[i], end]));

  return {
    box,
    surface(x, z) {
      const original = ground(x, z);
      if (original <= ceiling || x < box[0] || x > box[2] || z < box[1] || z > box[3]) return original;
      const point = [x, z];
      if (water.some(body => containsPoint(body, point))) return original;
      const distance = containsPoint(deck, point) ? 0
        : Math.min(...edges.map(([a, b]) => edgeDistance(point, a, b)));
      const part = clamp((distance - fullClearance) / (influence - fullClearance));
      const fade = 1 - part * part * (3 - 2 * part);
      return original + (ceiling - original) * fade;
    },
  };
}

export function nearDeckSpacing(box) {
  return box ? triangle => {
    const xs = triangle.map(point => point[0]);
    const zs = triangle.map(point => point[1]);
    return Math.min(...xs) < box[2] && Math.max(...xs) > box[0]
      && Math.min(...zs) < box[3] && Math.max(...zs) > box[1] ? 2.5 : 18;
  } : 18;
}
