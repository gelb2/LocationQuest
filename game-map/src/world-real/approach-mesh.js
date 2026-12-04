import { deckThickness } from '../mapped/bridge-details.js';
import { GeometryBatch, addBatch } from './geometry.js';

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

export function assembleApproachEdges(group, links, material) {
  const batch = new GeometryBatch();
  const bottom = ([x, y, z]) => [x, y - deckThickness, z];
  const depthUv = deckThickness / 5;
  for (const { frames } of links) {
    let traveled = 0;
    for (let i = 1; i < frames.length; i++) {
      const [left, right] = frames[i - 1];
      const [nextLeft, nextRight] = frames[i];
      const span = (Math.hypot(nextLeft[0] - left[0], nextLeft[2] - left[2])
        + Math.hypot(nextRight[0] - right[0], nextRight[2] - right[2])) / 2;
      const u = traveled / 5;
      traveled += span;
      const nextU = traveled / 5;
      batch.triangle(left, bottom(left), nextLeft, [[u, depthUv], [u, 0], [nextU, depthUv]]);
      batch.triangle(nextLeft, bottom(left), bottom(nextLeft), [[nextU, depthUv], [u, 0], [nextU, 0]]);
      batch.triangle(right, nextRight, bottom(right), [[u, depthUv], [nextU, depthUv], [u, 0]]);
      batch.triangle(nextRight, bottom(nextRight), bottom(right), [[nextU, depthUv], [nextU, 0], [u, 0]]);
    }
  }
  const edges = addBatch(group, batch, material);
  if (edges) edges.name = 'Songjeong approach edges';
  return edges;
}
