// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 보행자가 비켜설 자리. 우리 전차, 살아 있는 적 차량과 호위전차 둘레를 비운다.
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { liveLimit } from './waves.js';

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
    return field.cellOf(x, z).some(b => b.isDeck && b.state !== 'intact' && field.gap(b, x, z) < 1);
  };
  const avoid = (tile, x, z) => {
    const [ox, oz] = tile.offset;
    let moved;
    for (const h of heavies) {
      const dx = x + ox - h.x, dz = z + oz - h.z, d = Math.hypot(dx, dz), keep = h.r + 5, far = keep * 2.2;
      if (d >= far) continue;
      // 가까울수록 크게 물러나 언제나 궤도 밖에 선다. 물러난 사람은 탱크를 등진다.
      const to = keep + d * (far - keep) / far, ux = d > .1 ? dx / d : 1, uz = d > .1 ? dz / d : 0;
      [x, z] = [h.x + ux * to - ox, h.z + uz * to - oz];
      moved = [x, z, -Math.atan2(uz, ux)];
    }
    if (moved && field.cellOf(x + ox, z + oz).some(b => !b.isDeck && !b.over && field.gap(b, x + ox, z + oz) < .3)) return [1e6, 0, 0];
    return moved;
  };
  function reset() { obstacles.clear(); heavies.length = 0; }
  return {
    avoid, cutOff, reset,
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
