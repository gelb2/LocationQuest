// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 이펙트를 같은 자리에 같은 수로 계속 넣는다. 수치와 모양은 게임이 정한 그대로이고, 게임이 쓰는 함수를 그대로 부른다(풀은 그 함수들이 꺼내 쓴다).
import { Vector3 } from 'three';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:pour');
const at = new Vector3(), ahead = new Vector3(), right = new Vector3(), above = new Vector3(0, 1, 0);

/** 넣을 수 있는 것. `by` 는 부르는 게임의 함수, `every` 는 게임 시각(초)의 간격이다. `put(자리)` 의 자리는 처음 켤 때 전차 앞으로 정하고 옮기지 않는다. */
export const pours = {
  muzzle: { name: '주포 연기와 불꽃', by: 'muzzle', every: .8, put: spot => field.muzzle(at.copy(spot).addScaledVector(above, 4), ahead, right, above) },
  flak: { name: '플랙 폭발', by: 'flak', every: .25, put: ({ x, y, z }) => field.flak({ x, y: y + 24, z }) },
  blast: { name: '폭발', by: 'blast', every: .5, put: ({ x, y, z }) => field.blast(at.set(x, y + .6, z), 1) },
  dust: { name: '먼지', by: 'puff', every: .1, put({ x, y, z }, turn) { const a = turn * 2.4; field.puff(x + Math.cos(a) * 5, y + 1, z + Math.sin(a) * 5, Math.cos(a) * 2, 1.2, Math.sin(a) * 2, 1.6, 8, 2.2, .55, .55); } },
  grit: { name: '알갱이', by: 'grain', every: .1, put({ x, y, z }, turn) { const a = turn * 2.4; field.grain(x, y + 2, z, Math.cos(a) * 6, 7, Math.sin(a) * 6, .4, 2.4, [.36, .34, .31]); } },
  rods: { name: '신의 지팡이', by: 'rods', every: 6, put: ({ x, z }) => field.rods.strike(x, z) },
};

export function openPour(lifetime) {
  const on = new Map();
  let timer;
  function step() {
    for (const [name, state] of on) {
      const { every, put } = pours[name];
      // 창이 숨었다 돌아오면 밀린 만큼 몰아서 넣지 않는다.
      if (field.clock - state.next > 1) state.next = field.clock;
      for (; state.next <= field.clock; state.next += every) put(state.spot, state.turn++);
    }
  }
  /** 넣을 것을 정하고 넣고 있는 것을 돌려준다. 앞서 넣던 것은 자리를 지킨다. 이 판에 없는 이펙트는 뺀다. 신의 지팡이는 그 자리의 건물을 무너뜨린다. */
  function pour(wanted = []) {
    for (const name of wanted) if (!pours[name]) throw new Error('없는 이펙트 ' + name);
    const names = wanted.filter(name => field[pours[name].by]);
    for (const name of [...on.keys()]) if (!names.includes(name)) on.delete(name);
    const yaw = tankRoot.rotation.y;
    ahead.set(Math.sin(yaw), 0, Math.cos(yaw)); right.set(ahead.z, 0, -ahead.x);
    names.forEach((name, i) => {
      if (on.has(name)) return;
      const side = (i - (names.length - 1) / 2) * 9, spot = tankRoot.position.clone().addScaledVector(ahead, name === 'rods' ? 60 : 20).addScaledVector(right, side);
      spot.y = field.land(spot.x, spot.z);
      on.set(name, { spot, turn: 0, next: field.clock });
    });
    clearInterval(timer);
    timer = on.size ? setInterval(step, 50) : undefined;
    return [...on.keys()];
  }
  lifetime.defer(() => pour());
  return { pour, get pouring() { return [...on.keys()]; } };
}
