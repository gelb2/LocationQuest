const buildingId = 'osm/way/280058713:0';
const sourceVersion = 6;

// Metres estimated from the street views, with the footprint fixed by the source.
const floor = 10.45;
const eave = 19.1;
const podium = 4.35;
const pavement = { width: 16.3, y: floor - .15 };
const signTower = { start: 1.2, end: 19.2, inset: 10.4, rise: 5.4 };

function wall(start, end) {
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const length = Math.hypot(dx, dz);
  const tangent = [dx / length, dz / length];
  const outward = [tangent[1], -tangent[0]];
  return {
    length,
    at(along, y, offset = 0) {
      return [start[0] + tangent[0] * along + outward[0] * offset, y,
        start[1] + tangent[1] * along + outward[1] * offset];
    },
    project(x, z) {
      const px = x - start[0], pz = z - start[1];
      return [px * tangent[0] + pz * tangent[1], px * outward[0] + pz * outward[1]];
    },
  };
}

export function terminalPlan(buildings) {
  const item = buildings.find(record => record.id === buildingId && record.sourceVersion === sourceVersion);
  if (!item) return undefined;
  const [southeast, southwest, northwest, northeast] = item.ring;
  const sides = {
    south: wall(southeast, southwest),
    west: wall(southwest, northwest),
    north: wall(northwest, northeast),
  };
  const { west } = sides;
  return {
    item, sides, floor, eave, podium, signTower, pavement,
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
