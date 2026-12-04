import { woodland } from '../mapped/woodland.js';
import { drawBridge } from './bridge.js';
import { drawBuilding } from './building.js';
import { drawCar, drawLamp, drawSignal, drawStop } from './furniture.js';
import { distantBlocks, drawBlock } from './outskirts.js';
import { depth } from './projection.js';
import { drawRampart, ramparts } from './rampart.js';
import { drawTree } from './tree.js';

export function objectLayer(data, approach, around, bays) {
  const paintBridge = (ctx, bridge, camera, dusk) =>
    drawBridge(ctx, bridge, camera, dusk, data.surface.water, bridge.id === approach?.bridgeId ? approach.links : []);
  const cars = bays.filter(bay => bay.car).map(bay => ({ ...bay, baseY: around(...bay.point) + .3 }));
  const woods = woodland(data).map(({ x, z, seed }) => ({ id: 'wood:' + seed, point: [x, z], baseY: around(x, z) }));
  const layers = [
    [data.structures.buildings, drawBuilding],
    [distantBlocks(data, around), drawBlock],
    [ramparts(data.street.fences, around), drawRampart],
    [data.mobility.bridges, paintBridge],
    [[...data.vegetation.trees, ...woods], drawTree],
    [cars, drawCar],
    [data.street.lamps, drawLamp],
    [data.street.signals.filter(row => !row.role), drawSignal],
    [data.street.stops, drawStop],
  ];
  const objects = layers.flatMap(([features, draw]) => features.map(feature => ({
    feature, draw, heightOrder: depth(feature.point),
  })));
  objects.sort((a, b) => a.heightOrder - b.heightOrder);
  return (ctx, camera, dusk) => {
    for (const { feature, draw } of objects) draw(ctx, feature, camera, dusk);
  };
}
