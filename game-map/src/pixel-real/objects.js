import { drawBridge } from './bridge.js';
import { drawBuilding } from './building.js';
import { depth } from './projection.js';
import { drawTree } from './tree.js';

export function objectLayer(data, approach) {
  const paintBridge = (ctx, bridge, camera, dusk) =>
    drawBridge(ctx, bridge, camera, dusk, data.surface.water, bridge.id === approach?.bridgeId ? approach.links : []);
  const layers = [
    [data.structures.buildings, drawBuilding],
    [data.mobility.bridges, paintBridge],
    [data.vegetation.trees, drawTree],
  ];
  const objects = layers.flatMap(([features, draw]) => features.map(feature => ({
    feature, draw, heightOrder: depth(feature.point),
  })));
  objects.sort((a, b) => a.heightOrder - b.heightOrder);
  return (ctx, camera, dusk) => {
    for (const { feature, draw } of objects) draw(ctx, feature, camera, dusk);
  };
}
