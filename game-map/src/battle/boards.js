// 정본: [광고판 파괴와 다시 걸기](../../../SKY-ADS-CANON.md#광고판-파괴와-다시-걸기)
// 전투와 거리의 광고판을 잇는다. 포탄이 판을 지나면 판이 상하고, 부서지면 떨어지며, 건물이 무너지면 그 건물의 판도 떨어진다.
// 광고판은 적이 아니다. 적 목록·조준·격파 수·웨이브·레이더에 넣지 않는다.
import * as THREE from 'three';
import { spawnImpactExplosion, spawnSprite } from '../../../game-mode/src/effects/spawn.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { buildingDamageOf } from '../../../game-mode/src/weapons/catalog.js';
import { hooks } from './hooks.js';

// 벽에서 떨어져 서 있는 판. 포탄이 여기서 터진다. 벽 전광판과 옥상 바닥은 뒤의 건물이, 정류장 광고는 지나가는 포탄이 맡던 대로 둔다.
const standsAlone = new Set(['roof-screen', 'roof-board', 'pole-board', 'pole-screen', 'column', 'media-pole', 'media-pole-face', 'pole-board-face', 'pole-screen-face', 'blade-screen', 'blade-screen-face', 'balloon']);
// 건물에 맞은 것으로 세는 거리(0.7m)가 벽 앞 0.35m의 판보다 앞이라, 포탄의 자리를 그만큼 앞당겨 견준다.
const ahead = .7;
const at = new THREE.Vector3(), way = new THREE.Vector3(), spark = new THREE.Vector3(), drift = new THREE.Vector3();

export function wireBoards(world) {
  let boards;
  const height = (x, z) => world.roadAt(x, z);
  function burst(i, x, y, z) {
    at.set(x, y, z);
    spawnImpactExplosion(at, boards.half[i * 2] > 2 ? .55 : .3, true);
    for (let k = 0; k < 10; k++) {
      way.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).multiplyScalar(14);
      spawnSprite({ pos: spark.copy(at), vel: way, color: k % 2 ? 0xffc46b : 0xbfe4ff, size0: .3, size1: .04, life: .3 + Math.random() * .3, drag: .95, grav: -20, additive: true, opacity: 1 });
    }
  }
  const landed = (i, ground) => {
    const { pose } = boards, x = pose[i * 16 + 12] + pose[i * 16 + 8] * 3, z = pose[i * 16 + 14] + pose[i * 16 + 10] * 3;
    field.shock?.(x, z, .5);
    for (let k = 0; k < 4; k++) {
      way.set((Math.random() - .5) * 5, 1 + Math.random() * 1.5, (Math.random() - .5) * 5);
      spawnSprite({ pos: drift.set(x + way.x * .4, ground + .4, z + way.z * .4), vel: way, color: 0x8b8781, size0: 1.2, size1: 4.6, life: 1.5, drag: .92, opacity: .4, useCloud: true });
    }
  };
  field.boards = {
    /** 지도의 광고판을 넘겨받는다. 이미 무너진 건물의 판은 바로 비운다. */
    use(given) {
      if (!given || boards === given) return;
      boards = given;
      for (const [tile, items] of hooks.fallen) for (const id of items) boards.collapse(tile, id, height);
      boards.settle();
    },
    /** 이번 걸음에 포탄이 지난 판을 상하게 한다. 포탄이 판에서 터져야 하면 참. */
    strike(shot, dt) {
      if (!boards) return false;
      const p = shot.grp.position, { vel } = shot, reach = ahead / (vel.length() || 1);
      const i = boards.hit(p.x + vel.x * (reach - dt), p.y + vel.y * (reach - dt), p.z + vel.z * (reach - dt), p.x + vel.x * reach, p.y + vel.y * reach, p.z + vel.z * reach);
      if (i < 0) return false;
      const { kind, size: [w, h], share } = boards.sites[i];
      if (boards.damage(i, buildingDamageOf(shot), height)) {
        burst(i, p.x, p.y, p.z);
        if (kind !== 'shelter') field.argos?.board(share ? w / (share[1] - share[0]) : w, h);
      }
      return standsAlone.has(kind);
    },
    collapse(b) { if (boards && b.item && !b.isDeck) boards.collapse(b.tile.id, b.item.id, height); },
    step(dt, camera) {
      if (!boards) return;
      const { eye } = boards, e = camera.matrixWorld.elements, flat = Math.hypot(e[8], e[10]) || 1;
      eye.x = e[12]; eye.z = e[14]; eye.aheadX = -e[8] / flat; eye.aheadZ = -e[10] / flat;
      boards.step(dt, tankRoot.position.x, tankRoot.position.z, landed);
    },
    /** 전투를 닫는다. 떨어지던 판은 바로 땅에 내린다. */
    settle() { boards?.settle(); },
    restore() { boards?.restore(); },
  };
}
