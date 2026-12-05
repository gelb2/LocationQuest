import { GeometryBatch, addBatch } from './geometry.js';
import { drain } from './steps.js';
import { buildingStyle, hashId } from '../mapped/spatial.js';
import { facadeSkirt, storeys } from '../mapped/facade-grid.js';

/** Hips every edge up to a ridge along the longest side. Returns nothing for outlines a simple roof would not cover. */
export function tiledRoof({ ring, holes, roof }) {
  if (roof !== 'pitched' || holes.length) return undefined;
  const points = ring.slice(0, -1), count = points.length;
  const turn = index => {
    const [a, b, c] = [0, 1, 2].map(step => points[(index + step) % count]);
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  const turns = points.map((_, index) => turn(index));
  if (Math.min(...turns) < -1.2 && Math.max(...turns) > 1.2) return undefined;
  const [from, to] = points.map((point, index) => [point, points[(index + 1) % count]])
    .reduce((best, edge) => Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) ? edge : best);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), axis = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const along = points.map(([x, z]) => x * axis[0] + z * axis[1]), across = points.map(([x, z]) => z * axis[0] - x * axis[1]);
  const [low, high, left, right] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  const width = right - left, reach = Math.max(0, (high - low - width) / 2), middle = (low + high) / 2, side = (left + right) / 2;
  const ridge = [middle - reach, middle + reach].map(u => [u * axis[0] - side * axis[1], u * axis[1] + side * axis[0]]);
  const nearest = index => along[index] < middle ? 0 : 1;
  return points.map((point, index) => {
    const next = (index + 1) % count;
    return { a: point, b: points[next], top: ridge[nearest(index)], end: ridge[nearest(next)], rise: Math.min(2.6, width * .28) };
  });
}

export const assembleBuildings = (...args) => drain(buildingSteps(...args));

/** The walls and roofs of `buildings`, one building a step. */
export function* buildingSteps(group, buildings, { roofs, facades, roofTiles }, replaced) {
  const roofBatches = roofs.map(() => new GeometryBatch());
  const wallBatches = facades.map(() => new GeometryBatch());
  const tileBatches = (roofTiles ?? []).map(() => new GeometryBatch());
  for (const item of buildings) {
    yield;
    if (replaced?.has(item.id)) continue;
    const style = buildingStyle(item), roofY = item.baseY + item.heightM;
    const tiled = roofTiles && tiledRoof(item);
    if (tiled) {
      const batch = tileBatches[hashId(item.id) % roofTiles.length];
      for (const { a, b, top, end, rise } of tiled) {
        const [p, q, r, s] = [[a, 0], [b, 0], [top, rise], [end, rise]].map(([[x, z], lift]) => [x, roofY + lift, z]);
        batch.triangle(p, q, r);
        if (top !== end) batch.triangle(q, s, r);
      }
    } else roofBatches[style].floor(item, () => roofY);
    wallBatches[style].walls(item, item.baseY - facadeSkirt, roofY, { base: item.baseY, height: storeys(item).height, tone: hashId('tone' + item.id) % 100 / 100 });
  }
  roofBatches.forEach((batch, i) => addBatch(group, batch, roofs[i], { cast: true }));
  tileBatches.forEach((batch, i) => addBatch(group, batch, roofTiles[i], { cast: true }));
  wallBatches.forEach((batch, i) => addBatch(group, batch, facades[i], { cast: true }));
}

/** Walls from the lowest ground around a building up to its first floor, so none floats on a slope. */
export const assembleFoundations = (...args) => drain(foundationSteps(...args));

export function* foundationSteps(group, buildings, ground, material, replaced) {
  const batch = new GeometryBatch();
  for (const item of buildings) {
    yield;
    if (replaced?.has(item.id)) continue;
    const top = item.baseY - facadeSkirt + .02;
    const low = Math.min(...item.ring.map(([x, z]) => ground(x, z)));
    if (low < top) batch.walls(item, low - .3, top);
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Building foundations';
}
