import { GeometryBatch, addBatch } from './geometry.js';
import { buildingStyle } from '../mapped/spatial.js';
import { facadeSkirt } from '../mapped/facade-grid.js';

export function assembleBuildings(group, buildings, { roofs, facades }, replaced) {
  const roofBatches = roofs.map(() => new GeometryBatch());
  const wallBatches = facades.map(() => new GeometryBatch());
  for (const item of buildings) {
    if (replaced?.has(item.id)) continue;
    const style = buildingStyle(item), roofY = item.baseY + item.heightM;
    roofBatches[style].floor(item, () => roofY);
    wallBatches[style].walls(item, item.baseY - facadeSkirt, roofY, true);
  }
  roofBatches.forEach((batch, i) => addBatch(group, batch, roofs[i], { cast: true }));
  wallBatches.forEach((batch, i) => addBatch(group, batch, facades[i], { cast: true }));
}

/** Walls from the lowest ground around a building up to its first floor, so none floats on a slope. */
export function assembleFoundations(group, buildings, ground, material, replaced) {
  const batch = new GeometryBatch();
  for (const item of buildings) {
    if (replaced?.has(item.id)) continue;
    const top = item.baseY - facadeSkirt + .02;
    const low = Math.min(...item.ring.map(([x, z]) => ground(x, z)));
    if (low < top) batch.walls(item, low - .3, top);
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Building foundations';
}
