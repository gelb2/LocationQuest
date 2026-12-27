// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 부딪친 둘레의 나무·시설·세워 둔 차·전선·난간을 한 번에 쓰러뜨리고, 전차와 호위전차가 밟은 자리를 찾는다.
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { crownBox, emptyBox } from './shadow-patch.js';

const crown = new Float64Array(6);

/** 궤도 네 개: 차체에서 본 자리 x, z 와 반폭, 반길이(m). */
export const tracks = [[2.55, 4.15, 1.5, 4.1], [-2.55, 4.15, 1.5, 4.1], [5.05, -1.65, 1.6, 5.2], [-5.05, -1.65, 1.6, 5.2]];
/** 탱크의 발밑(궤도 네 개와 차체 폭)에 드는지. */
export const under = (x, z, more = .3) => {
  const { x: tx, z: tz } = tankRoot.position, sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y), dx = x - tx, dz = z - tz, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  return Math.abs(lx) < (lz > 2.8 ? 3.6 : 6.2) + more && lz > -6.9 - more && lz < 8.3 + more;
};

export function streetKnock(frame, { cuts, memory, trees, fixtures, cars }) {
  /** (x, z) 둘레 `reach` 안의 나무·가로등·전신주·신호등·표지판을 바깥쪽으로 쓰러뜨린다. 밑동이 높이 `y`에서 `below`m 아래와 3m 위 사이인 시설만 닿는다. 상판 위와 밑의 것을 가른다. */
  function knock(x, z, reach, vehicles = false, wanted = (a, b) => Math.hypot(a - x, b - z) < reach, mine = true, y = undefined, below = 9) {
    const level = base => y === undefined || base < y + 3 && base > y - below;
    for (const tile of field.tiles.values()) {
      const { half } = frame;
      if (!tile.details || Math.abs(tile.offset[0] - x) >= half + reach || Math.abs(tile.offset[1] - z) >= half + reach) continue;
      const { offset: [ox, oz] } = tile, hit = (a, b) => wanted(a + ox, b + oz);
      cuts.take(tile.planting, 'fell', hit, [x - ox, z - oz, reach + 1], (row, color) => {
        trees.fell(row, color, tile.offset, x, z);
        field.shade(crownBox(emptyBox(crown), row, tile.offset));
        memory.remember(tile, { x: row.x, z: row.z, tree: true });
        field.add('나무');
      });
      fixtures.begin();
      const touches = (a, b, mesh, matrices, i) => level(matrices[i + 13]) && ((fixtures.stands(mesh) || vehicles && mesh.name === 'Car paint')
        ? hit(a, b) : vehicles && mesh.name === 'Coach' && [-4.4, -1.5, 1.5, 4.4].some(t => hit(a + matrices[i + 8] * t, b + matrices[i + 10] * t)));
      cuts.take(tile.details, 'take', touches, [x - ox, z - oz, reach + 6], (mesh, at, color) => {
        memory.remember(tile, { x: at[12], z: at[14] });
        if (mesh.userData.range?.[0] >= 100) return;
        if (mesh.name === 'Car paint' || mesh.name === 'Coach') {
          const large = mesh.name === 'Coach';
          cars.crush(large ? 'coach ' + mesh.userData.look : mesh.userData.look, at, tile.offset, large ? undefined : color, { large, mine });
          return;
        }
        fixtures.fell(mesh, at, tile.offset, x, z);
      });
      if (vehicles) for (const row of tile.pilotis?.take(hit) ?? []) {
        memory.remember(tile, { x: row[0], z: row[2] });
        cars.crushParked(row, tile.offset, mine);
      }
      fixtures.commit();
      cuts.cutWires(tile, hit);
      cuts.flatten(tile, x - ox, z - oz, reach, hit, y);
    }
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
    tread() {
      if (field.squad) treadSquad();
      const speed = Math.abs(late.steeringPolicy.vL) + Math.abs(late.steeringPolicy.vR);
      if (speed > .3 && field.tick % 3 === 0) knock(tankRoot.position.x, tankRoot.position.z, 10, true, (a, b) => under(a, b), true, tankRoot.position.y, 3);
    },
  };
}
