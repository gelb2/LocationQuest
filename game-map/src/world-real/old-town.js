import { courtyardRoof, courtyardWalls, namsanHouse } from './namsan-hanok.js';
import { frameOf } from '../mapped/frame.js';
import { within } from '../mapped/stop-sites.js';
import { GeometryBatch, PaintedBatch, addBatch, ownership } from './geometry.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { farRoofs } from './part-spans.js';

const stone = '#b3aa99', plaster = '#e8e1cf', timber = '#7d4330', door = '#a8875c';
const eave = 1.35, wallPiece = 5;
// 조각 하나의 한옥을 한 덩어리로 두면 화면 밖의 집까지 그린다. 이 길이(m)의 구역마다 따로 묶는다.
const district = 320;

/** The city wall ends where a gate stands in it. */
export const inGate = plans => (x, z) => plans.some(plan => {
  if (plan.kind !== '성문') return false;
  const [along, out] = within(plan, [x, z]);
  return Math.abs(along) < plan.long + 1.2 && Math.abs(out) < plan.wide + 4;
});

export function townSteps(group, data, ground, mats, { own, gates }) {
  return oldTownSteps(group, data, ground, mats, own, inGate(gates));
}

const corner = ({ x, z, u }, along, across) => [x + u[0] * along - u[1] * across, z + u[1] * along + u[0] * across];
const sides = (frame, long, wide) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => corner(frame, long * s, wide * t))
  .map((start, index, all) => wallFrame(start, all[(index + 1) % 4]));

/** A hipped tile roof that sags towards the eaves and turns up at the corners. `simple` is the far roof: the same eaves, corners and ridge in fewer pieces (`farRoofError`, part-spans.js). */
function tiles(batch, frame, long, wide, y, simple = false) {
  const rise = wide * .74, ridge = Math.max(long * .22, long - wide * .78), rows = simple ? 2 : 4, columns = simple ? 2 : 6;
  const at = (s, t, end) => {
    const reach = long + (ridge - long) * t, half = wide * (1 - t);
    const lift = y + rise * (.62 * t + .38 * t * t) + .55 * Math.abs(s) ** 3 * (1 - t) ** 2;
    return end ? [end * reach, s * half, lift] : [s * reach, half, lift];
  };
  const put = ([along, across, height], turn = 1) => {
    const [x, z] = corner(frame, along * turn, across * turn);
    return [x, height, z];
  };
  const normalAt = (s, t, end, turn) => {
    const reach = long + (ridge - long) * t, half = wide * (1 - t), u = frame.u;
    const dsH = 1.65 * s * Math.abs(s) * (1 - t) ** 2, dtH = rise * (.62 + .76 * t) - 1.1 * Math.abs(s) ** 3 * (1 - t);
    let sx, sy, sz, tx, ty, tz;
    if (end) {
      sx = 0; sy = dsH; sz = t < 1 ? half : wide;
      tx = ridge - long; ty = t < 1 ? dtH : rise * 1.38; tz = t < 1 ? -s * wide : 0;
    } else {
      sx = reach; sy = dsH; sz = 0;
      tx = s * (ridge - long); ty = dtH; tz = -wide;
    }
    const na = sy * tz - sz * ty, nh = sz * tx - sx * tz, nb = sx * ty - sy * tx;
    const wx = turn * (u[0] * na - u[1] * nb), wz = turn * (u[1] * na + u[0] * nb), len = Math.hypot(wx, nh, wz) || 1;
    return [wx / len, nh / len, wz / len];
  };
  for (const turn of [1, -1]) for (const end of [0, 1]) for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const [s, r] = [column, column + 1].map(step => step / columns * 2 - 1), [t, v] = [row / rows, (row + 1) / rows];
    const [[a, na], [b, nb], [c, nc], [d, nd]] = [[s, t], [r, t], [r, v], [s, v]].map(([p, q]) => [put(at(p, q, end), turn), normalAt(p, q, end, turn)]);
    batch.triangleNormals(a, b, c, na, nb, nc);
    if (end === 0 || row < rows - 1) batch.triangleNormals(a, c, d, na, nc, nd);
  }
  const top = wallFrame(corner(frame, -ridge, 0), corner(frame, ridge, 0));
  relief(batch, top, -.2, top.length + .2, y + rise - .18, y + rise + .34, -.2, .2);
}

/** Posts with plastered walls and doors between them. Left out is only what stays covered when the walls break apart too:
 * the beam lies over the tops of the posts between the corners, the corner posts hold its ends, and the plaster stands behind the doors. */
function storey(paint, frame, long, wide, y, height) {
  for (const wall of sides(frame, long, wide)) {
    const bays = Math.max(1, Math.round(wall.length / 2.9)), bay = wall.length / bays;
    face(paint.in(plaster), wall, 0, wall.length, y, y + height, -.12);
    for (let index = 0; index <= bays; index++) relief(paint.in(timber), wall, index * bay - .15, index * bay + .15, y, y + height, -.2, .08, index === 0 || index === bays);
    relief(paint.in(timber), wall, 0, wall.length, y + height - .34, y + height, -.2, .06, true, false);
    for (let index = 0; index < bays; index++) relief(paint.in(door), wall, index * bay + .5, (index + 1) * bay - .5, y + .35, y + height - .6, -.1, .03, true, true, false);
  }
}

/** Tiled timber buildings and the fortress wall. Their plans are recorded. Heights and parts are display estimates. The photographed ones are built on their own. */
export function* oldTownSteps(group, { structures, street, manifest }, ground, mats, own, inGate) {
  const items = structures.buildings.filter(item => item.roof === 'hanok'), walls = street.fences.filter(row => row.role === 'city_wall');
  const districts = new Map(), masonry = new GeometryBatch(), caps = new GeometryBatch();
  let built = 0;
  for (const item of items) {
    if (own.has(item.id)) continue;
    if (++built % 4 === 0) yield;
    const key = item.ring[0].map(value => Math.floor(value / district)).join();
    let part = districts.get(key);
    if (!part) districts.set(key, part = { roof: new GeometryBatch(), far: new GeometryBatch(), paint: new PaintedBatch({ textured: false }) });
    const { roof, far, paint } = part;
    const cover = (...spot) => { tiles(roof, ...spot); tiles(far, ...spot, true); };
    ownership.id = item.id;
    const frame = frameOf(item.ring), { long, wide } = frame, low = Math.min(...item.ring.map(([px, pz]) => ground(px, pz)));
    const house = namsanHouse(item, manifest?.namsanTower);
    if (house) {
      courtyardWalls(paint, house, low);
      courtyardRoof(roof, item, house);
      courtyardRoof(far, item, house, true);
      continue;
    }
    let floor = item.baseY + .45;
    // The four sides of the base close its corners by themselves.
    for (const wall of sides(frame, long + .55, wide + .55)) relief(paint.in(stone), wall, 0, wall.length, low - .5, floor, -.7, 0, true, false);
    const two = wide / long > .8 && long * wide > 60, height = two ? 2.9 : 2.7;
    storey(paint, frame, long, wide, floor, height);
    cover(frame, long + eave, wide + eave, floor + height - .1);
    if (!two) continue;
    const inset = Math.min(wide, long) * .34;
    floor += height + inset * .5;
    storey(paint, frame, long - inset, wide - inset, floor, 2.5);
    cover(frame, long - inset + eave, wide - inset + eave, floor + 2.4);
  }
  ownership.id = undefined;
  for (const { path } of walls) for (let index = 1; index < path.length; index++) {
    const [a, b] = [path[index - 1], path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.round(length / wallPiece));
    const at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    for (let piece = 0; piece < count; piece++) {
      if (inGate(...at((piece + .5) / count))) continue;
      const wall = wallFrame(at(piece / count), at((piece + 1) / count)), [x, , z] = wall.at(wall.length / 2, 0);
      const around = [-4, 0, 4].map(reach => wall.at(wall.length / 2, 0, reach)).map(([px, , pz]) => ground(px, pz)), top = ground(x, z) + 2.3;
      relief(masonry, wall, -.1, wall.length + .1, Math.min(...around) - 1, top, -.85, .85);
      relief(masonry, wall, .16, wall.length - .16, top, top + 1, -.45, .45);
      relief(caps, wall, .06, wall.length - .06, top + 1, top + 1.2, -.62, .62);
    }
  }
  const tile = mats.hallRoof, painted = mats.hallTimber;
  const batches = [...districts.values()].flatMap(({ roof, far, paint }) => [[roof, tile, 'Tiled roofs'], [far, tile, farRoofs], [paint, painted, 'Timber halls']]);
  for (const [batch, material, name] of [...batches, [caps, mats.fortressCap ?? tile, 'Fortress wall'], [masonry, mats.fortress, 'Fortress wall']]) {
    yield;
    const mesh = addBatch(group, batch, material, { cast: true });
    // 한옥은 원 밖에서 먼 상자가 맡는다. 성벽에는 상자가 없어 안개가 다 덮을 때까지 성벽이 선다(stand-ring.js).
    if (mesh) { mesh.name = name; if (name !== 'Fortress wall') mesh.userData.ringed = true; }
  }
}
