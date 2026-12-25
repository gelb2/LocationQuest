// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 적을 거둔다. 처치된 잔해와 도로망 밖으로 처진 적, 다시 투입할 때 남은 적, 돌아가는 편대가 여기서 빠진다.
import { crushedWrecks, enemies } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { cover } from './level.js';

function retire(i) {
  const e = enemies[i];
  if (e.alive) {
    if (e.shadowMesh) e.shadowMesh.visible = false;
    field.stats.retired++;
  }
  if (!crushedWrecks.some(w => w.root === e.root)) e.root.visible = false;
  enemies.splice(i, 1);
}

/** `attackers` 는 지금 쏘는 적, `outside` 는 화면 밖인지 보는 함수다. */
export function withdrawals(attackers, outside) {
  return {
    /** 반전이 끝나면 불러온 편대는 지나간 뒤 돌아오지 않는다. */
    jets() {
      for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].alive && enemies[i].called && enemies[i].jetPhase === 'cooldown') { attackers.drop(enemies[i]); retire(i); }
    },
    far() {
      // 재투입 때만 새 출발점의 도로망 밖에 남은 무리를 풀에 돌려준다.
      // 주행이나 조각 교체 중에는 아래의 방향·시야 조건을 유지한다.
      const { x, z } = tankRoot.position;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i], p = e.root.position;
        if (!e.alive || Math.hypot(p.x - x, p.z - z) <= cover) continue;
        attackers.drop(e);
        retire(i);
      }
    },
    /** 남은 적을 모두 거둔다. */
    all() { for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].alive) retire(i); },
    /** 처치된 적과 뒤로 처진 적을 거둔다. */
    behind() {
      const { x, z } = tankRoot.position, yaw = field.travelYaw(), sin = Math.sin(yaw), cos = Math.cos(yaw);
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i], p = e.root.position;
        if (e.alive) {
          const ahead = (p.x - x) * sin + (p.z - z) * cos;
          // 도로망 밖으로 처진 적은 쫓아올 길이 없다. 카메라가 뒤를 비추는 동안에도 거둬야 다음 웨이브가 나온다.
          const stranded = ahead < 0 && Math.hypot(p.x - x, p.z - z) > cover;
          if (!stranded && (ahead >= -300 || e.root.visible && !outside(p.x, p.y + e.aimY, p.z, e.radius + 4))) continue;
        }
        retire(i);
      }
    },
  };
}
