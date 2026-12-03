import { Color, Float32BufferAttribute } from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { shoreline } from '../mapped/shoreline.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';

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

export function assembleBankJoin(group, data, ground, material) {
  const batch = new GeometryBatch();
  const moisture = [];
  const endAt = new Map();
  const startAt = new Map();
  function triangle(a, b, c, aWet, bWet, cWet) {
    batch.triangle(a, b, c, [a, b, c].map(([x, , z]) => [x / groundTextureSpan, z / groundTextureSpan]));
    moisture.push(aWet, bWet, cWet);
  }
  for (const { a, b } of shoreline(data.surface.water, data.manifest.bounds)) {
    const sections = bankStations(a, b, ground, data.elevation.waterY);
    if (!sections.length) continue;
    for (let i = 1; i < sections.length; i++) {
      const previous = sections[i - 1], next = sections[i];
      triangle(previous.wet, next.wet, previous.edge, 1, 1, .65);
      triangle(previous.edge, next.wet, next.edge, .65, 1, .65);
      triangle(previous.edge, next.edge, previous.land, .65, .65, 0);
      triangle(previous.land, next.edge, next.land, 0, .65, 0);
    }
    startAt.set(a.join(','), sections[0]);
    endAt.set(b.join(','), sections.at(-1));
  }
  for (const [node, end] of endAt) {
    const start = startAt.get(node);
    if (!start) continue;
    triangle(end.wet, start.wet, end.edge, 1, 1, .65);
    triangle(end.edge, start.land, end.land, .65, 0, 0);
  }
  const mesh = addBatch(group, batch, material);
  if (mesh) {
    const tint = new Color();
    const colors = new Float32Array(batch.vertices.length);
    for (let i = 0; i < colors.length; i += 3) {
      const x = batch.vertices[i], z = batch.vertices[i + 2];
      groundTint(tint, x, ground(x, z), z).toArray(colors, i);
    }
    mesh.geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    mesh.geometry.setAttribute('bankMoisture', new Float32BufferAttribute(moisture, 1));
  }
  return mesh;
}
