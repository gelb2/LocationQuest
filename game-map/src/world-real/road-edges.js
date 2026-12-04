import { Color, Float32BufferAttribute } from 'three';
import { roadLift } from '../mapped/bridge-approach.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';

const minimumDrop = roadLift + .18;
const segmentLength = 1.5;
const tolerance = 1e-6;
const mixes = (a, b, fraction) => a.map((value, i) => value + (b[i] - value) * fraction);
const groundUv = points => points.map(([x, , z]) => [x / groundTextureSpan, z / groundTextureSpan]);

function containsOnSegment([x, , z], [a, b]) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const [u, v] = [x - a[0], z - a[1]];
  const distance = dx * dx + dz * dz;
  if (!distance) return false;
  const along = dx * u + dz * v;
  return Math.abs(dx * v - dz * u) <= tolerance * Math.sqrt(distance)
    && along >= -tolerance && along <= distance + tolerance;
}

export function roadIsFootpath({ role }) {
  return ['cycleway', 'footway', 'steps', 'path', 'pedestrian'].includes(role);
}

export function roadEdgeTerrain(deck, water, clearance, routes) {
  const [west, north, east, south] = clearance.box;
  function touches({ ring }) {
    const xs = ring.map(point => point[0]), zs = ring.map(point => point[1]);
    return Math.min(...xs) < east && Math.max(...xs) > west && Math.min(...zs) < south && Math.max(...zs) > north;
  }
  const avoid = [deck, ...water, ...routes.filter(touches)];
  return {
    touches,
    at(x, z) {
      if (x < west || x > east || z < north || z > south) return undefined;
      if (avoid.some(shape => containsPoint(shape, [x, z]))) return undefined;
      return clearance.surface(x, z);
    },
  };
}

export function appendRoadEdges(walls, surface, from, road, ground) {
  const segments = [road.ring, ...road.holes].flatMap(ring =>
    ring.slice(1).map((b, index) => [ring[index], b]));
  function join(a, b) {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    const count = Math.ceil(length / segmentLength);
    for (let step = 0; step < count; step++) {
      const p = mixes(a, b, step / count), q = mixes(a, b, (step + 1) / count);
      const [start, middle, end] = [p, mixes(p, q, .5), q].map(([x, , z]) => ground(x, z));
      if (![start, middle, end].every(Number.isFinite)) continue;
      const drop = Math.max(p[1] - start, q[1] - end);
      if (drop <= minimumDrop) continue;
      const bottom = (point, width) => {
        const x = point[0] - dz * width / length, z = point[2] + dx * width / length;
        const y = ground(x, z);
        return Number.isFinite(y) ? [x, Math.min(y, point[1]) - .07, z] : undefined;
      };
      const ideal = Math.min(drop * .95, 2.4);
      for (const width of [ideal, ideal / 2, ideal / 4, 0]) {
        const low = bottom(p, width), nextLow = bottom(q, width);
        if (low && nextLow && bottom(mixes(p, q, .5), width)) {
          walls.triangle(p, low, q, groundUv([p, low, q]));
          walls.triangle(q, low, nextLow, groundUv([q, low, nextLow]));
          break;
        }
      }
    }
  }
  for (let offset = from; offset < surface.vertices.length; offset += 9) {
    const corners = [0, 3, 6].map(index => surface.vertices.slice(offset + index, offset + index + 3));
    for (const [index, start] of corners.entries()) {
      const end = corners[(index + 1) % 3];
      if (segments.some(segment => containsOnSegment(start, segment) && containsOnSegment(end, segment))) join(start, end);
    }
  }
}

export function tintRoadEdges(mesh) {
  const vertices = mesh.geometry.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const tint = new Color();
  for (let i = 0; i < vertices.count; i++) {
    groundTint(tint, vertices.getX(i), vertices.getY(i), vertices.getZ(i)).toArray(colors, i * 3);
  }
  mesh.geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
}
