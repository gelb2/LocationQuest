import { GeometryBatch, addBatch } from './geometry.js';
import { shoreline } from '../mapped/shoreline.js';

export function bankStations(a, b, ground, level) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  if (length < .09) return [];
  const count = Math.ceil(length / 2.6);
  const nx = dz / length, nz = -dx / length;
  return Array.from({ length: count + 1 }, (_, i) => {
    const x = a[0] + dx * (i / count), z = a[1] + dz * (i / count);
    const [landX, landZ] = [x + nx * 2.6, z + nz * 2.6];
    return {
      wet: [x - nx * .65, level - .19, z - nz * .65],
      edge: [x, Math.max(level - .04, ground(x, z) + .035), z],
      land: [landX, Math.max(level - .035, ground(landX, landZ) + .048), landZ],
    };
  });
}

function strip(batch, a, b) {
  batch.triangle(a.wet, b.wet, a.edge);
  batch.triangle(a.edge, b.wet, b.edge);
  batch.triangle(a.edge, b.edge, a.land);
  batch.triangle(a.land, b.edge, b.land);
}

export function assembleBankJoin(group, data, ground, material) {
  const batch = new GeometryBatch();
  const endAt = new Map();
  const startAt = new Map();
  for (const { a, b } of shoreline(data.surface.water, data.manifest.bounds)) {
    const sections = bankStations(a, b, ground, data.elevation.waterY);
    if (!sections.length) continue;
    for (let i = 1; i < sections.length; i++) strip(batch, sections[i - 1], sections[i]);
    startAt.set(a.join(','), sections[0]);
    endAt.set(b.join(','), sections.at(-1));
  }
  for (const [node, end] of endAt) {
    const start = startAt.get(node);
    if (!start) continue;
    batch.triangle(end.wet, start.wet, end.edge);
    batch.triangle(end.edge, start.land, end.land);
  }
  addBatch(group, batch, material);
}
