// 정본: [치트 검증판](../../../../design/BATTLE-CANON.md#치트-검증판)
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { strikes } from '../../battle/breach.js';
import { blocked, press } from './buttons.js';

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

  const keyOf = i => document.querySelectorAll('#battle-strikes button')[i];
  /** 화면의 타격 단추를 누른다. 접혀 있으면 도구 단추로 먼저 편다. 지면을 고르는 타격은 `tap` 이 화면을 누른다.
   * `done` 은 발동했는지, `why` 는 누르지 못했거나 눌러도 바뀌지 않은 까닭이다. */
  function push(name, tap) {
    const i = order(name), { breach } = field, keys = document.getElementById('battle-strikes');
    if (!keys || !breach.built(i)) return { done: false, why: '단추 없음' };
    if (!breach.ready(i)) return { done: false, why: '' };
    if (keys.hidden) {
      const why = press(document.querySelector('#battle-breach .breach-tool'), () => !keys.hidden);
      if (why) return { done: false, why: '도구: ' + why };
    }
    const used = field.stats.breachUsed[name], fired = () => field.stats.breachUsed[name] > used;
    const why = press(keyOf(i), () => fired() || breach.aiming === i);
    for (let n = 0; tap && breach.aiming === i && n < 6; n++) tap(n);
    if (breach.aiming === i) breach.cancel();
    return { done: fired(), why };
  }
  /** 도구를 편 동안 누를 수 없는 타격 단추와 그 까닭. */
  const lostKeys = () => strikes.map(({ name }, i) => [name, blocked(keyOf(i))]).filter(([, why]) => why);

  return { strike, push, lostKeys, block, spoofLeft: () => field.breach.left(order('iffSpoof')) };
}
