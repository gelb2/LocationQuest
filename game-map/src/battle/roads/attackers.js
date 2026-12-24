// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
// 지금 우리 전차를 치는 적. 웨이브마다 정한 수만큼만 한꺼번에 쏜다.
import { enemies } from '../../../../game-mode/src/enemies/assets.js';
import { foeOf, seesFoe } from '../../../../game-mode/src/escort/foe.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';

export function attackerList(waves) {
  const attackers = new Set();
  return {
    drop(e) { attackers.delete(e); },
    clear() { attackers.clear(); },
    // 반전한 전투기는 우리 전차를 치지 않으므로 동시 주공격 수에 들지 않는다. 반전 전에 전차로 오던 전투기는 쏘지 않고 지나간다.
    has: e => e.isJet && (e.prey || field.spoofing?.()) ? Boolean(e.prey) : attackers.has(e),
    assign() {
      attackers.clear();
      if (!late.enemyFireEnabled) return;
      const slots = waves.level.slots;
      for (const e of enemies) {
        if (!e.alive || !e.root.visible || !e.isJet || e.prey || e.jetProgress < -105 || e.jetProgress > -10) continue;
        attackers.add(e);
        if (attackers.size >= slots) return;
      }
      for (const e of enemies) {
        if (!e.alive || !e.root.visible || e.isJet || e.crushing) continue;
        const d = e.root.position.distanceToSquared((foeOf(e)?.root ?? tankRoot).position);
        if (d < 121 || d > 122 * 122 || !seesFoe(e)) continue;
        attackers.add(e);
        if (attackers.size >= slots) return;
      }
    },
  };
}
