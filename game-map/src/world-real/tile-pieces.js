// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 외벽 장식, 1층 가게, 거리의 물건을 네모난 칸으로 나눠 짓는다. 눈이 칸에 가까이 갈 때 그 칸만 만든다.
import { buildingDetailSteps } from './building-details.js';
import { facadePropSteps, streetIndex } from './facade-props.js';
import { pilotisItems } from './factory/pilotis.js';
import { groundFloorSteps } from './ground-floor.js';
import { parkingSteps } from './parked-cars.js';
import { roadEdges } from './road-edges.js';
import { roofLists } from './roof-props.js';
import { streetObjectSteps } from './street-objects.js';

// Building trims, shop fronts and the objects of the street come by squares, each when the eye comes within reach of it.
/** `half` 는 조각 한 변의 절반, `size` 는 칸 한 변이다. `replaced` 는 따로 만든 건물, `faced` 는 앞면을 따로 만든 건물, `taken(point)` 는 거리 물건을 놓지 않는 자리, `noParking(point)` 는 차를 세우지 않는 자리다.
 * 옥상 물건과 벽 물건은 `putRoofs(lists, piece, gen)`, `putProps(lists, piece, gen)` 로, 가게의 불은 `addShop(light, piece, gen)` 로, 거리 불은 `addLight(light, piece, gen)` 로 건넨다. */
export function tilePieces(tile, { half, size, mats, signs, stops, replaced, faced, taken, noParking, owner, profile, putRoofs, putProps, addShop, addLight }) {
  const { data, terrainAt, roadAt } = tile, boxes = [], edges = roadEdges(data, roadAt);
  for (let z = -half; z < half; z += size) for (let x = -half; x < half; x += size) boxes.push([x, z, x + size, z + size]);
  // A square at the tile's edge also takes the kerbs that run just past it.
  const edgeBox = ([x0, z0, x1, z1]) => [x0 <= -half ? -Infinity : x0, z0 <= -half ? -Infinity : z0, x1 >= half ? Infinity : x1, z1 >= half ? Infinity : z1];
  let kerbOwner = null;
  function tasks(piece) {
    const [x0, z0, x1, z1] = piece.box, gen = ++piece.generation;
    const alive = () => tile.state !== 'gone' && piece.generation === gen;
    const inside = ({ point: [x, z] }) => x >= x0 && x < x1 && z >= z0 && z < z1, pick = list => list.filter(inside);
    const fronts = { ...data, structures: { ...data.structures, buildings: pick(data.structures.buildings) } };
    const raisedFronts = { ...fronts, structures: { ...fronts.structures, buildings: pilotisItems(fronts.structures.buildings) } };
    const street = { ...data, street: { ...data.street, lamps: pick(data.street.lamps), signals: pick(data.street.signals), fences: pick(data.street.fences), wallsApart: true, paintApart: true, crosswalks: pick(data.street.crosswalks), humps: pick(data.street.humps), parkingLots: pick(data.street.parkingLots) } };
    const list = [
      function* (group) {
        const lists = roofLists();
        yield* buildingDetailSteps(group, raisedFronts, replaced, faced, lists, owner);
        if (alive()) {
          for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
          putRoofs(lists, piece, gen);
        }
      },
      function* (group) {
        const light = yield* groundFloorSteps(group, fronts, terrainAt, replaced, faced, signs);
        if (alive()) addShop(light, piece, gen);
      },
      function* () {
        tile.streets ??= streetIndex(data);
        const lists = yield* facadePropSteps(raisedFronts.structures.buildings, replaced, faced, { ground: terrainAt, built: tile.buildingAt, street: tile.streets });
        if (alive()) putProps(lists, piece, gen);
      },
      function* (group) {
        const fixtures = yield* streetObjectSteps(group, street, roadAt, mats, stops, taken);
        if (alive()) {
          fixtures.light(profile().glow);
          const light = () => fixtures.light(profile().glow);
          if (addLight) addLight(light, piece, gen);
          else tile.light.push(light);
        }
      },
      function* (group) {
        let kerbs = false;
        if (!kerbOwner && alive()) { kerbOwner = piece; piece.hasKerbs = true; kerbs = data; }
        yield* parkingSteps(group, street, terrainAt, mats.laneWhite, noParking, kerbs);
      },
      // Kerbs and the railings between lanes are smaller than a pixel past the reach of small parts.
      group => edges(group, mats, edgeBox([x0, z0, x1, z1])),
    ].map((run, index) => ({ klass: 2, label: 'piece ' + index, piece, gen, run }));
    piece.tasks = list;
    return list;
  }
  return boxes.map(box => {
    const piece = {
      box, queued: false, generation: 0, groups: [], tasks: [], lights: [], shops: [], hasKerbs: false,
      releaseKerbs() { if (piece.hasKerbs) { piece.hasKerbs = false; if (kerbOwner === piece) kerbOwner = null; } },
      run: () => tasks(piece),
    };
    return piece;
  });
}
