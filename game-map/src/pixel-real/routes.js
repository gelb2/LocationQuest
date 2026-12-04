import { areaIndex } from '../mapped/area-index.js';
import { aside } from '../mapped/aside.js';
import { driveRoutes } from '../mapped/drives.js';

/** Lines the moving cars and people follow, with the height of every point. They do not show real traffic. */
export function pixelRoutes(data, ground) {
  const deck = areaIndex(data.mobility.bridges), footway = areaIndex(data.street.roadSurfaces.filter(shape => shape.role === 'sidewalk'));
  const line = points => {
    let length = 0;
    return points.map(([x, z], index) => {
      if (index) length += Math.hypot(x - points[index - 1][0], z - points[index - 1][1]);
      return [x, z, Math.max(ground(x, z), deck(x, z)?.deckY ?? -1e3), length];
    });
  };
  const walks = data.mobility.roads.flatMap(road => (road.middles ?? []).flatMap(({ path, widthM }) => [-1, 1].map(side => aside(path, side * (widthM / 2 + 1)))))
    .filter(path => path.filter(([x, z]) => footway(x, z)).length >= path.length * .8).map(line).filter(path => path.at(-1)[3] > 22);
  return { drives: driveRoutes(data).map(line), walks };
}
