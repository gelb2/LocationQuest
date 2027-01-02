// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 부딪친 둘레의 나무·시설·세워 둔 차·전선·난간을 한 번에 쓰러뜨리고, 전차와 호위전차가 밟은 자리를 찾는다.
import { apartFloors } from '../../../game-mode/src/enemies/floors.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { pressed } from '../world-real/detail-range/crowds.js';
import { crownBox, emptyBox } from './shadow-patch.js';

const crown = new Float64Array(6);

/** 궤도 네 개: 차체에서 본 자리 x, z 와 반폭, 반길이(m). */
export const tracks = [[2.55, 4.15, 1.5, 4.1], [-2.55, 4.15, 1.5, 4.1], [5.05, -1.65, 1.6, 5.2], [-5.05, -1.65, 1.6, 5.2]];
/** 탱크의 발밑(궤도 네 개와 차체 폭)에 드는지. 높이 `y` 를 주면 다른 층의 것은 발밑이 아니다. */
export const under = (x, z, more = .3, y) => {
  const { x: tx, y: ty, z: tz } = tankRoot.position;
  if (apartFloors(y, ty)) return false;
  const sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  return Math.abs(lx) < (lz > 2.8 ? 3.6 : 6.2) + more && lz > -6.9 - more && lz < 8.3 + more;
};

/** 전차가 나무에 닿았는지. `share` 는 수관 반지름 가운데 닿은 것으로 치는 몫이다. */
const onTree = (a, b, row, share) => under(a, b, Math.max(.3, row.spread * share), row.y);
/** 달리는 전차의 발밑. 나무는 수관 반지름의 0.75 안으로 들어오면 닿은 것이다. */
const treadOn = (a, b, row) => row ? onTree(a, b, row, .75) : under(a, b);
/** 놓은 전차의 차체 범위에 수관이 닿을 수 있는 밑동의 가장 먼 거리(m). 가장 넓은 숲 나무의 수관 반지름이 약 10m 다. */
const standReach = 25;

/** 길가와 주차장, 필로티 밑에 세워 둔 차. */
const parked = new Set(['Car paint', 'Pilotis cars']);

/** 난간 한 칸은 밟으면 땅에 눌리고, 여러 칸을 이은 먼 상자는 사라진다. 이미 눌린 칸은 다시 보지 않는다. */
function railPressed(hit, { userData: { panel } }, m, i) {
  if (m[i + 5] < .5) return false;
  const count = Math.max(2, Math.ceil(Math.hypot(m[i], m[i + 2]) / 1.2));
  for (let step = 0; step <= count; step++) if (hit(m[i + 12] + m[i] * step / count, m[i + 14] + m[i + 2] * step / count)) return panel ? pressed : true;
  return false;
}

export function streetKnock(frame, { cuts, memory, trees, fixtures, cars }) {
  /** (x, z) 둘레 `reach` 안의 나무·가로등·전신주·신호등·표지판을 바깥쪽으로 쓰러뜨린다. 밑동이 높이 `y`에서 `below`m 아래와 3m 위 사이인 시설만 닿는다. 상판 위와 밑의 것을 가른다. */
  function knock(x, z, reach, vehicles = false, wanted = (a, b) => Math.hypot(a - x, b - z) < reach, mine = true, y = undefined, below = 9) {
    const level = base => y === undefined || base < y + 3 && base > y - below;
    for (const tile of field.tiles.values()) {
      const { half } = frame;
      if (!tile.details || Math.abs(tile.offset[0] - x) >= half + reach || Math.abs(tile.offset[1] - z) >= half + reach) continue;
      const { offset: [ox, oz] } = tile, hit = (a, b, row) => wanted(a + ox, b + oz, row);
      // 나무는 수관이 넓어 밑동이 `reach` 밖이어도 닿는다.
      cuts.take(tile.planting, 'fell', hit, [x - ox, z - oz, reach + 12], (row, color) => {
        trees.fell(row, color, tile.offset, x, z);
        field.shade(crownBox(emptyBox(crown), row, tile.offset));
        memory.remember(tile, { x: row.x, z: row.z, tree: true });
        field.add('나무');
      });
      fixtures.begin();
      const touches = (a, b, mesh, matrices, i) => level(matrices[i + 13]) && ((fixtures.stands(mesh) || vehicles && parked.has(mesh.name))
        ? hit(a, b) : vehicles && mesh.name === 'Coach' && [-4.4, -1.5, 1.5, 4.4].some(t => hit(a + matrices[i + 8] * t, b + matrices[i + 10] * t)));
      const press = (a, b, mesh, matrices, i) => mesh.name === 'Guard fences' ? level(matrices[i + 13]) && railPressed(hit, mesh, matrices, i) : touches(a, b, mesh, matrices, i);
      cuts.take(tile.details, 'take', press, [x - ox, z - oz, reach + 14], (mesh, at, color) => {
        // 멀리서 이은 난간은 지우기만 한다.
        if (mesh.name === 'Guard fences') return;
        memory.remember(tile, { x: at[12], z: at[14] });
        if (parked.has(mesh.name) || mesh.name === 'Coach') {
          const large = mesh.name === 'Coach';
          cars.crush(large ? 'coach ' + mesh.userData.look : mesh.userData.look, at, tile.offset, large ? undefined : color, { large, mine });
          return;
        }
        fixtures.fell(mesh, at, tile.offset, x, z);
      });
      fixtures.commit();
      cuts.cutWires(tile, hit);
      cuts.flatten(tile, x - ox, z - oz, reach, hit, y);
    }
  }
  // 전차를 놓은 자리의 나무. 쓰러뜨리지 않고 처음부터 없던 것처럼 뺀다.
  let clearing;
  const near = [0, 0, standReach];
  const inHull = (a, b, row) => onTree(a + clearing.offset[0], b + clearing.offset[1], row, 1);
  const removed = row => {
    field.shade(crownBox(emptyBox(crown), row, clearing.offset));
    memory.remember(clearing, { x: row.x, z: row.z, tree: true });
  };
  function clearTile(tile) {
    const { x, z } = tankRoot.position, [ox, oz] = tile.offset, most = frame.half + standReach;
    if (Math.abs(ox - x) >= most || Math.abs(oz - z) >= most) return;
    clearing = tile;
    near[0] = x - ox; near[1] = z - oz;
    cuts.take(tile.planting, 'fell', inHull, near, removed);
    clearing = undefined;
  }
  /** `only` 조각, 없으면 열린 조각 모두에서 전차의 차체 범위에 수관이 닿는 나무를 뺀다. */
  function clearStand(only) {
    if (only) clearTile(only);
    else for (const tile of field.tiles.values()) clearTile(tile);
  }
  // 호위전차의 발밑(폭 4.8m, 길이 8m).
  let treading;
  const underSquad = (a, b) => {
    const { x, z } = treading.root.position, yaw = treading.root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw), dx = a - x, dz = b - z;
    return Math.abs(dx * cos - dz * sin) < 2.4 && Math.abs(dx * sin + dz * cos) < 4.1;
  };
  /** 한 걸음에 많아야 한 대씩, 한 대는 여덟 걸음에 한 번 본다. */
  function treadSquad() {
    const unit = field.tick % 2 ? undefined : field.squad.units[field.tick / 2 % 4];
    if (!unit?.live || Math.abs(unit.speed) < .3) return;
    treading = unit;
    knock(unit.root.position.x, unit.root.position.z, 5, true, underSquad, false, unit.root.position.y, 3);
  }
  return {
    knock,
    clearStand,
    tread() {
      if (field.squad) treadSquad();
      const speed = Math.abs(late.steeringPolicy.vL) + Math.abs(late.steeringPolicy.vR);
      if (speed > .3 && field.tick % 3 === 0) knock(tankRoot.position.x, tankRoot.position.z, 10, true, treadOn, true, tankRoot.position.y, 3);
    },
  };
}
