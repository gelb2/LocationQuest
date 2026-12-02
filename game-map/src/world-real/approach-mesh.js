import { GeometryBatch } from './geometry.js';

export function approachMesh(approach, material) {
  const batch = new GeometryBatch();
  for (let i = 1; i < approach.frames.length; i++) {
    const [a, b] = approach.frames[i - 1];
    const [c, d] = approach.frames[i];
    batch.triangle(a, c, b);
    batch.triangle(b, c, d);
  }
  const mesh = batch.mesh(material, { cast: true });
  mesh.name = 'Songjeong approach ' + approach.roadId;
  return mesh;
}
