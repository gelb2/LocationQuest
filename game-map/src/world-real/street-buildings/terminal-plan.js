import { wallFrame } from './exterior-geometry.js';

const buildingId = 'osm/way/280058713:0';
const sourceVersion = 6;

// Metres estimated from the street views, with the footprint fixed by the source.
const eave = 19.1;
const podium = 4.35;
const pavementWidth = 16.3;
const signTower = { start: 1.2, end: 19.2, inset: 10.4, rise: 5.4 };

export function terminalPlan(buildings) {
  const item = buildings.find(record => record.id === buildingId && record.sourceVersion === sourceVersion);
  if (!item) return undefined;
  const floor = item.baseY + .35, pavement = { width: pavementWidth, y: floor - .15 };
  const [southeast, southwest, northwest, northeast] = item.ring;
  const sides = {
    south: wallFrame(southeast, southwest),
    west: wallFrame(southwest, northwest),
    north: wallFrame(northwest, northeast),
  };
  const rear = item.ring.slice(4).map((end, index) => wallFrame(item.ring[index + 3], end)).filter(wall => wall.length > 4);
  const { west } = sides;
  return {
    item, sides, rear, floor, eave, podium, signTower, pavement,
    views: {
      corner: {
        eye: west.at(-41, floor + 2.1, 34),
        target: west.at(40, floor + 8.7, 2),
      },
      front: {
        eye: west.at(west.length * .73, floor + 2.1, 35),
        target: west.at(west.length * .73, floor + 7.2, 0),
      },
    },
  };
}
