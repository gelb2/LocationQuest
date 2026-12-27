// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 넘어진 가로등과 신호등, 부서진 차를 거리에 따라 그린다. 가까우면 전투 묶음의 모형, 멀면 지도의 먼 시설과 함께 그리는 상자다.
// 거르는 차례는 거리의 끝, 화면 밖, 건물에 가린 것, 단계다. 모형의 화면 밖과 가림은 전투 묶음(moving-rows.js)이 거르고 그림자는 남긴다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules } from '../shared/draw-rules.js';
import { cellSight, coverWatch, sightWatch } from '../world-real/cell-sight.js';
import { touch } from '../world-real/picture-size.js';
import { shareOf, stepOf } from '../world-real/step-of.js';

const none = [0, 0], unseen = -1;

/** `laid` 는 놓인 것의 집합, `boxes` 는 지도 전체가 함께 쓰는 상자 묶음(detail-range/boxes.js)이다. 상자 묶음이 없는 장면에서는 모형만 그린다. */
export function shelfView(laid, boxes) {
  const rules = drawRules({ battle: true, touch }), lines = { fallenLamp: rules.fallenLamp, crushedCar: rules.crushedCar };
  const own = boxes?.owner(), eye = new THREE.Vector3(), ball = new THREE.Sphere(), sight = cellSight(), watch = sightWatch();
  const behind = coverWatch((view, { at, radius: r }) => coveredByBuildings(view, at.x - r, at.y - r, at.z - r, at.x + r, at.y + r, at.z + r));
  let dirty = true, fading = false, drawn = false;

  /** 놓은 것의 자리가 바뀌었는지 보고, 바뀌었으면 감싸는 공을 다시 잰다. */
  function settled(slot) {
    const { mesh, model, placed } = slot;
    mesh.updateMatrix();
    const { elements } = mesh.matrix;
    let same = slot.known;
    for (let i = 0; i < 16; i++) if (placed[i] !== elements[i]) { placed[i] = elements[i]; same = false; }
    if (same) return true;
    slot.known = true;
    ball.copy(model.ball).applyMatrix4(mesh.matrix);
    slot.at.copy(ball.center); slot.radius = ball.radius;
    return false;
  }
  function step(slot, seconds, scale) {
    const { at, radius, now } = slot, before = now === unseen ? undefined : now, metres = Math.max(0, at.distanceTo(eye) - radius);
    const next = stepOf(lines[slot.model.kind], before, metres, scale, radius * 2);
    if (before === undefined) { slot.now = slot.was = next; slot.since = -Infinity; }
    else if (next !== before) { slot.was = before; slot.now = next; slot.since = seconds; }
  }
  /** 단계 `level` 의 상자. 모형의 단계와 끝 밖에서는 없다. */
  const boxesOf = ({ model: { far } }, level) => level === 1 ? far?.lod : level === 2 ? far?.impostor : undefined;

  return {
    /** 놓거나 치웠다. 다음 그림에서 다시 고른다. */
    moved() { dirty = true; },
    /** 새로 놓은 것은 가까이에서 부서진 것이라 모형에서 시작한다. */
    fresh(slot) { slot.now = slot.was = unseen; slot.known = false; dirty = true; },
    /** 탐색에서는 전투의 움직이는 것을 그리지 않는다. */
    hide() { if (drawn) own.begin(); drawn = false; dirty = true; },
    /** `seconds` 는 지난 시간, `scale` 은 1m가 1m 앞에서 차지하는 그림 화소다. */
    show(camera, seconds, scale) {
      if (!own || !laid.size && !drawn) return;
      camera.updateMatrixWorld();
      eye.setFromMatrixPosition(camera.matrixWorld);
      let changed = dirty || fading;
      for (const slot of laid) if (!settled(slot)) changed = true;
      if (!changed && !watch.stale(camera, eye) && !behind.stale(camera, seconds)) return;
      if (watch.take(camera, eye)) for (const slot of laid) slot.now = unseen;
      dirty = fading = drawn = false;
      sight.aim(camera);
      behind.start(seconds);
      own.begin();
      for (const slot of laid) {
        step(slot, seconds, scale);
        const share = slot.was === slot.now ? 1 : shareOf(slot.since, seconds), { at, radius, placed, mesh: { userData: { color } } } = slot;
        if (share < 1) fading = true; else slot.was = slot.now;
        // 모형이 물러나는 동안에는 상자가 점묘로 나타나고, 다 나타나면 모형을 거둔다.
        slot.close = slot.now === 0 || slot.was === 0 && slot.model.far !== undefined;
        slot.reveal();
        if (slot.shelf !== undefined || !sight.ball(at.x, at.y, at.z, radius)) continue;
        const near = boxesOf(slot, slot.now), old = share < 1 ? boxesOf(slot, slot.was) : undefined;
        if (!near && !old || behind.hides(camera, slot)) continue;
        if (near) { own.put(near, placed, 0, none, color, 0, share < 1 ? 1 + share : 0); drawn = true; }
        if (old) { own.put(old, placed, 0, none, color, 0, -1 - share); drawn = true; }
      }
    },
    close() { if (own) boxes.drop(own); },
  };
}
