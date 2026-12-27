// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// 게임은 서 있는 건물만 옅어질 수 있는 곳에 걸쳤을 때 화소를 버리는 명령이 든 재질로 그린다(world-real/cover-split.js). 절단 조각(battle/cut.js)과 골조, 땅에 남은 벽(battle/ruin-walls.js)은 어디에 있든 늘 그 재질이다.
// 켜면 이것들도 같은 자리로 가른다. 걸친 것만 그 재질로, 나머지는 게임이 만들어 둔 쌍둥이로 그린다.
import { Sphere } from 'three';
import { parting } from '../../battle/ruin-walls.js';
import { covering, solidOf } from '../../world-real/cover-split.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:cover-skip');

export function openCoverSkip({ renderer, count }) {
  const { renderBufferDirect } = renderer, ball = new Sphere(), read = new WeakMap(), rests = new WeakSet();
  let on = false, waiting;
  /** 쌍둥이의 값은 한 장에 한 번만 원본에서 옮긴다. 조각 수백 개가 재질 하나를 나눠 쓴다. */
  function solidFor(material) {
    const { frame } = renderer.info.render, known = read.get(material);
    if (known && known.frame === frame && frame !== undefined) return known.solid;
    const solid = solidOf(material);
    if (solid) { read.set(material, { solid, frame }); rests.add(solid); }
    return solid;
  }
  function touches(object, geometry) {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center: { x, y, z }, radius: r } = ball.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
    return covering.region.touches(x - r, y - r, z - r, x + r, y + r, z + r);
  }
  const mine = (camera, from, geometry, material, object, group) => {
    const send = paint => renderBufferDirect.call(renderer, camera, from, geometry, paint, object, group);
    // 그림자는 `from` 이 비어 있고 깊이 재질로 그린다.
    if (!(on || waiting) || !from) { send(material); return; }
    const piece = geometry.userData.cutSlot, left = object.name === 'Ruin walls', solid = (piece || left && !on) && solidFor(material);
    if (!on) {
      // 켜기 전에 색도 깊이도 적지 않고 한 번 그려 셰이더를 엮는다. 바로 뒤에 원래 재질로 그리므로 화면은 같다.
      if (solid && !waiting.has(material)) {
        waiting.add(material);
        const { colorWrite, depthWrite } = solid;
        solid.colorWrite = solid.depthWrite = false;
        try { send(solid); } finally { solid.colorWrite = colorWrite; solid.depthWrite = depthWrite; }
      }
      send(material);
      return;
    }
    // 남은 벽은 한 메시라 칸을 고르는 자리(ruin-walls.js)에서 이미 갈랐다.
    const whole = left ? rests.has(material) : Boolean(solid) && !touches(object, geometry);
    send(whole && solid ? solid : material);
    if (whole) count();
  };
  if (renderBufferDirect) renderer.renderBufferDirect = mine;
  return {
    has: () => Boolean(covering.region),
    ready() { waiting ??= new WeakSet(); },
    start() {
      on = true;
      Object.assign(parting, { touches: covering.region.touches, solid: solidFor });
      return () => { on = false; parting.touches = parting.solid = undefined; };
    },
    close() { if (renderer.renderBufferDirect === mine) renderer.renderBufferDirect = renderBufferDirect; waiting = undefined; },
  };
}
