// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 구역이 보인 뒤에 붙는 것을 한 장면에 몇 ms씩 짓는다.
import * as THREE from 'three';

/** `cut(group)` 은 다 지은 묶음을 자르는 걸음이고, `join(group)` 은 자른 묶음을 장면에 붙인다. */
export function sceneGrowth(cut, join) {
  const later = [];
  let building;
  /** Builds the surroundings a step at a time until `until` (a time of performance.now()); at least one step if `surely`.
   * Returns whether more are waiting. */
  function grow(until = Infinity, surely = false) {
    if (!surely && performance.now() >= until) return later.length > 0 || Boolean(building);
    do {
      if (!building) {
        const task = later.shift();
        if (!task) return false;
        const group = new THREE.Group();
        // The part is built, then its small pieces are cut into squares, before it joins the world.
        building = { group, steps: (function* () {
          const steps = task(group);
          if (typeof steps?.next === 'function') yield* steps;
          yield* cut(group);
        })() };
      }
      if (!building.steps.next().done) continue;
      const { group } = building;
      building = undefined;
      if (group.children.length) join(group);
    } while (performance.now() < until);
    return later.length > 0 || Boolean(building);
  }
  return { grow, push(...tasks) { later.push(...tasks); } };
}
