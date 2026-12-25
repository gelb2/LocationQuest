// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 보행자가 비켜설 자리. 우리 전차, 살아 있는 적 차량과 호위전차 둘레를 비운다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { strayed } from '../world-real/walkers.js';
import { liveLimit } from './waves.js';

/** 궤도 둘레로 비우는 너비(m)와, 그 몇 배 안의 사람까지 물러나는가. */
const room = 5, spread = 2.2;

export function streetAvoid() {
  const heavies = [];
  const obstacles = new ReusePool(5 + liveLimit, () => ({ x: 0, z: 0, r: 0 }), () => heavies.shift());
  function avoidAt(x, z, r) {
    const row = obstacles.dequeue();
    row.x = x; row.z = z; row.r = r;
    heavies.push(row);
  }
  /** 끊긴 다리 위에는 사람이 없다. 부서진 자리는 탐색에도 남으므로 투입과 상관없이 답한다. */
  const cutOff = (tile, x, z) => {
    x += tile.offset[0]; z += tile.offset[1];
    const here = field.cellOf(x, z);
    for (let i = 0; i < here.length; i++) if (here[i].isDeck && here[i].state !== 'intact' && field.gap(here[i], x, z) < 1) return true;
    return false;
  };
  /** 이 길에 물러날 사람이 있는가. 걷는 자리 어디에도 닿는 차가 없으면 `avoid`는 아무도 옮기지 않는다. */
  const stirs = ({ offset }, { west, north, east, south }) => {
    for (let i = 0; i < heavies.length; i++) {
      const h = heavies[i], x = h.x - offset[0], z = h.z - offset[1], far = (h.r + room) * spread + strayed;
      if (x > west - far && x < east + far && z > north - far && z < south + far) return true;
    }
    return false;
  };
  /** 비켜설 자리와 방향을 `out`에 적고 참을 돌려준다. 물러난 자리가 건물 안이면 1e6m로 적어 그리지 않게 한다. */
  const avoid = (tile, x, z, out) => {
    const ox = tile.offset[0], oz = tile.offset[1];
    let moved = false;
    for (let i = 0; i < heavies.length; i++) {
      const h = heavies[i], dx = x + ox - h.x, dz = z + oz - h.z, d = Math.sqrt(dx * dx + dz * dz), keep = h.r + room, far = keep * spread;
      if (d >= far) continue;
      // 가까울수록 크게 물러나 언제나 궤도 밖에 선다. 물러난 사람은 탱크를 등진다.
      const to = keep + d * (far - keep) / far, ux = d > .1 ? dx / d : 1, uz = d > .1 ? dz / d : 0;
      x = h.x + ux * to - ox; z = h.z + uz * to - oz;
      out[0] = x; out[1] = z; out[2] = -Math.atan2(uz, ux);
      moved = true;
    }
    if (!moved) return false;
    const there = field.cellOf(x + ox, z + oz);
    for (let i = 0; i < there.length; i++) if (!there[i].isDeck && !there[i].over && field.gap(there[i], x + ox, z + oz) < .3) { out[0] = 1e6; out[1] = 0; out[2] = 0; break; }
    return true;
  };
  function reset() { obstacles.clear(); heavies.length = 0; }
  return {
    avoid, cutOff, stirs, reset,
    /** 이번 걸음에 비킬 것을 다시 적는다. */
    watch() {
      reset();
      avoidAt(tankRoot.position.x, tankRoot.position.z, 7);
      for (const e of enemies) if (e.alive && e.root.visible !== false && e.kind !== 'air') avoidAt(e.root.position.x, e.root.position.z, 3.4);
      if (field.squad) for (const { live, root } of field.squad.units) if (live) avoidAt(root.position.x, root.position.z, 3.4);
    },
    counts: () => obstacles.counts(),
  };
}
