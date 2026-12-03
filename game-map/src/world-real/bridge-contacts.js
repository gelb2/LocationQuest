import * as THREE from 'three';
import { GeometryBatch, addBatch, triangulate } from './geometry.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

function sideOf([ax, az], [bx, bz], [x, z]) {
  return (bx - ax) * (z - az) - (bz - az) * (x - ax);
}

function clipToTriangle(polygon, triangle) {
  const winding = Math.sign(sideOf(...triangle));
  if (!winding) return [];
  for (let edge = 0; edge < 3 && polygon.length; edge++) {
    const a = triangle[edge];
    const b = triangle[(edge + 1) % 3];
    const clipped = [];
    let previous = polygon[polygon.length - 1];
    let previousSide = winding * sideOf(a, b, previous);
    for (const current of polygon) {
      const currentSide = winding * sideOf(a, b, current);
      if ((previousSide < 0) !== (currentSide < 0)) {
        const t = previousSide / (previousSide - currentSide);
        clipped.push(previous.map((value, axis) => value + t * (current[axis] - value)));
      }
      if (currentSide >= 0) clipped.push(current);
      previous = current;
      previousSide = currentSide;
    }
    polygon = clipped;
  }
  return polygon;
}

function deckEdgeFade([x, z], outline) {
  let distance = .10;
  for (const ring of [outline.ring, ...outline.holes]) {
    for (let i = 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1];
      const dx = ring[i][0] - ax;
      const dz = ring[i][1] - az;
      const lengthSquared = dx * dx + dz * dz;
      if (!lengthSquared) continue;
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1);
      distance = Math.min(distance, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  const fade = distance / .10;
  return fade * fade * (3 - 2 * fade);
}

export function addRailContacts(group, outline, railRuns) {
  const { points, faces } = triangulate(outline);
  const deckTriangles = faces.map(face => face.map(index => [points[index].x, points[index].y]));
  const contacts = new GeometryBatch();
  const colors = [];
  const height = outline.deckY + .012;
  for (const { normal, posts } of railRuns) {
    for (const [x, z] of posts) {
      const direction = containsPoint(outline, [x + normal[0] * .32, z + normal[1] * .32]) ? 1 : -1;
      const nx = normal[0] * direction;
      const nz = normal[1] * direction;
      const center = [x + nx * .32, z + nz * .32, 1];
      const rim = Array.from({ length: 16 }, (_, index) => {
        const angle = index * Math.PI / 8;
        const across = Math.cos(angle) * .38;
        const along = Math.sin(angle) * .44;
        return [center[0] + nx * across - nz * along, center[1] + nz * across + nx * along, 0];
      });
      for (let i = 0; i < rim.length; i++) {
        const wedge = [center, rim[i], rim[(i + 1) % rim.length]];
        for (const deckTriangle of deckTriangles) {
          const clipped = clipToTriangle(wedge, deckTriangle);
          for (let j = 2; j < clipped.length; j++) {
            const a = clipped[0];
            const b = clipped[j - 1];
            const c = clipped[j];
            const area = sideOf(a, b, c);
            if (Math.abs(area) < 1e-10) continue;
            const face = area > 0 ? [a, c, b] : [a, b, c];
            contacts.triangle(...face.map(([px, pz]) => [px, height, pz]));
            for (const vertex of face) {
              const alpha = vertex[2] * deckEdgeFade(vertex, outline);
              colors.push(1, 1, 1, alpha);
            }
          }
        }
      }
    }
  }
  if (!colors.length) return;
  const material = new THREE.MeshBasicMaterial({
    color: 0x28231e,
    vertexColors: true,
    opacity: .42,
    transparent: true,
    depthWrite: false,
  });
  const mesh = addBatch(group, contacts, material, { receive: false });
  mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
}
