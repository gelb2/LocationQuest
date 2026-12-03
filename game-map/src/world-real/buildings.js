import { GeometryBatch, addBatch } from './geometry.js';
import { buildingStyle } from '../mapped/spatial.js';
import { facadeSkirt } from '../mapped/facade-grid.js';

export function assembleBuildings(group, buildings, { roofs, facades }, replacedId) {
  const roofBatches = roofs.map(() => new GeometryBatch());
  const wallBatches = facades.map(() => new GeometryBatch());
  for (const item of buildings) {
    if (item.id === replacedId) continue;
    const style = buildingStyle(item), roofY = item.baseY + item.heightM;
    roofBatches[style].floor(item, () => roofY);
    wallBatches[style].walls(item, item.baseY - facadeSkirt, roofY, true);
  }
  roofBatches.forEach((batch, i) => addBatch(group, batch, roofs[i], { cast: true }));
  wallBatches.forEach((batch, i) => addBatch(group, batch, facades[i], { cast: true }));
}
