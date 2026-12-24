// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 넘어지는 중인 나무와 시설. 하나의 목록에서 뒤부터 기울이고, 땅에 닿으면 먼지를 낸다.
import * as THREE from 'three';
import { spawnSprite } from '../../../game-mode/src/effects/spawn.js';
import { field } from '../../../game-mode/src/field/hook.js';

/** 나무가 멈추는 기울기. */
export const treeRest = 1.46;

export function streetTipping() {
  const list = [], puffAt = new THREE.Vector3(), velocity = new THREE.Vector3();
  return {
    start(it) { list.push(it); },
    drop(it) { const index = list.indexOf(it); if (index >= 0) list.splice(index, 1); },
    clear() { list.length = 0; },
    /** `trees` 와 `fixtures` 는 제 것을 기울이는 lean, 밑동의 자리를 답하는 foot, 다 넘어졌을 때의 rest 를 준다. `dusty` 가 거짓이면 먼지를 내지 않는다. */
    step(dt, trees, fixtures, dusty = true) {
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i], kind = it.tree ? trees : fixtures, rest = it.tree ? treeRest : 1.5;
        it.v += 5.5 * Math.sin(Math.max(.15, it.angle)) * dt;
        it.angle = Math.min(rest, it.angle + it.v * dt);
        kind.lean(it);
        if (it.angle < rest) continue;
        const foot = kind.foot(it), bx = foot?.x + it.dir[0] * 4, bz = foot?.z + it.dir[1] * 4;
        if (dusty && Number.isFinite(bx)) for (let p = 0; p < 4; p++) spawnSprite({ pos: puffAt.set(bx + (Math.random() - .5) * 3, field.land(bx, bz) + .4, bz + (Math.random() - .5) * 3), vel: velocity.set((Math.random() - .5) * 3, 1 + Math.random(), (Math.random() - .5) * 3), color: it.tree ? 0x5f5a44 : 0x7c7770, size0: 1, size1: 3.6, life: 1.1, drag: .92, grav: .3, opacity: .4, useCloud: true });
        kind.rest(it);
        list.splice(i, 1);
      }
    },
  };
}

/** 부딪친 자리의 바깥쪽을 `dir` 에 적는다. */
export function away(dir, x, z) {
  const d = Math.hypot(x, z);
  dir[0] = d > .1 ? x / d : 1;
  dir[1] = d > .1 ? z / d : 0;
}
