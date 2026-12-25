// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { strikes } from '../../battle/breach.js';

const nearby = [];

/** 타격 단추를 누르고 쏠 자리를 고른다. `charging()` 은 게이지 치트가 켜져 있는지다. */
export function openStrikes(charging) {
  const order = name => strikes.findIndex(item => item.name === name);
  /** 단추와 같은 길로 부른다. 지면을 고르는 타격은 `point` 에 쏜다. */
  function strike(name, point) {
    const i = order(name), { breach } = field, used = field.stats.breachUsed[name];
    if (!breach.built(i)) return { built: false };
    if (breach.aiming >= 0) breach.cancel();
    if (!breach.ready(i) && charging()) breach.damage(500);
    breach.press(i);
    const picking = breach.aiming === i;
    if (picking && point) breach.fire(point);
    return { built: true, aimed: picking, used: field.stats.breachUsed[name] === used + 1 };
  }
  /** 전차 둘레에서 서 있는 건물이 가장 많이 모인 자리. */
  function block() {
    const { x, z } = tankRoot.position;
    let best = { x: x + 50, y: 0, z }, most = -1;
    for (let i = 0; i < 24; i++) for (const away of [55, 75]) {
      const px = x + Math.sin(i * Math.PI / 12) * away, pz = z + Math.cos(i * Math.PI / 12) * away;
      let n = 0;
      if (field.ready2(px, pz)) for (const b of field.near(px, pz, 24, nearby)) if (!b.isDeck && b.state === 'intact') n++;
      if (n > most) { most = n; best = { x: px, y: field.land(px, pz), z: pz }; }
    }
    return { ...best, buildings: most };
  }

  return { strike, block, spoofLeft: () => field.breach.left(order('iffSpoof')) };
}
