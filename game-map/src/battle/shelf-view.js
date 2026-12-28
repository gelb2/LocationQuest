// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 넘어진 가로등과 신호등, 부서진 차를 거리에 따라 그린다. 가까우면 전투 묶음의 모형, 멀면 지도의 먼 시설과 함께 그리는 상자다.
// 단계와 거리의 끝은 카메라가 조금 움직일 때마다 고르고, 화면 밖은 카메라가 바뀐 장마다 물건의 상자로 본다. 화면에 처음 든 것만 건물에 가렸는지 묻는다.
// 모형의 화면 밖과 가림은 전투 묶음(moving-rows.js)이 거르고 그림자는 남긴다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules } from '../shared/draw-rules.js';
import { coverWatch, sightWatch } from '../world-real/cell-sight.js';
import { touch } from '../world-real/picture-size.js';
import { shareOf, stepOf } from '../world-real/step-of.js';
import { pixelStep } from '../world-real/thin-parts.js';

const none = [0, 0], unseen = -1;

/** `laid` 는 놓인 것의 집합, `boxes` 는 지도 전체가 함께 쓰는 상자 묶음(detail-range/boxes.js)이다. 상자 묶음이 없는 장면에서는 모형만 그린다. */
export function shelfView(laid, boxes) {
  const rules = drawRules({ battle: true, touch }), lines = { fallenLamp: rules.fallenLamp, crushedCar: rules.crushedCar };
  const own = boxes?.owner(), eye = new THREE.Vector3(), ball = new THREE.Sphere(), watch = sightWatch();
  // `picked` 는 이번에 고른 단계에 상자가 있는 것이다. 화면 밖의 것도 담는다. `aimed` 는 마지막으로 화면을 본 카메라의 행렬, `core` 와 `arms` 는 견주는 상자의 가운데와 반쪽 세 축이다.
  const picked = [], frustum = new THREE.Frustum(), lens = new THREE.Matrix4(), aimed = new Float64Array(16), core = new Float64Array(3), arms = new Float64Array(9);
  let pixel = 0, flat = false;
  const behind = coverWatch((view, { at, radius: r }) => coveredByBuildings(view, at.x - r, at.y - r, at.z - r, at.x + r, at.y + r, at.z + r));
  let dirty = true, fading = false, drawn = false;

  /** 놓은 것의 자리가 바뀌었는지 보고, 바뀌었으면 감싸는 공을 다시 잰다. */
  function settled(slot) {
    const { mesh, model, placed } = slot;
    mesh.updateMatrix();
    const { elements } = mesh.matrix;
    let same = slot.known;
    // `placed` 는 GPU 와 같은 32비트 소수라, 행렬의 값도 32비트로 줄여 견준다.
    for (let i = 0; i < 16; i++) { const value = Math.fround(elements[i]); if (placed[i] !== value) { placed[i] = value; same = false; } }
    if (same) return true;
    slot.known = slot.anew = true;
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

  /** 카메라의 자리, 방향, 화각이 앞 장과 다르면 화면의 여섯 면을 다시 적고 참이다. */
  function aim(camera) {
    const { elements } = lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), wide = pixelStep.value / camera.projectionMatrix.elements[5];
    let same = wide === pixel;
    for (let i = 0; i < 16; i++) if (aimed[i] !== elements[i]) { aimed[i] = elements[i]; same = false; }
    if (same) return false;
    pixel = wide; flat = !camera.isPerspectiveCamera;
    frustum.setFromProjectionMatrix(lens, camera.coordinateSystem, camera.reversedDepth);
    return true;
  }
  /** `core` 와 `arms` 에 적은 상자가 화면의 어느 한 면 밖에 통째로 있지 않은가. 가는 상자는 셰이더가 한 화소로 넓히므로(thin-parts.js) 그 자리의 한 화소를 더한다. */
  function meets() {
    const x = core[0], y = core[1], z = core[2], grown = pixel * (flat ? 1 : Math.hypot(x - eye.x, y - eye.y, z - eye.z));
    for (let p = 0; p < 6; p++) {
      const { normal: { x: a, y: b, z: c }, constant } = frustum.planes[p];
      const reach = Math.abs(a * arms[0] + b * arms[1] + c * arms[2]) + Math.abs(a * arms[3] + b * arms[4] + c * arms[5]) + Math.abs(a * arms[6] + b * arms[7] + c * arms[8]);
      if (a * x + b * y + c * z + constant + reach + grown < 0) return false;
    }
    return true;
  }
  /** 행렬 `m` 으로 놓은 상자들 가운데 하나라도 화면에 드는가. 놓는 식은 상자 묶음의 `put` 과 같다. */
  function inFrame(boxes, m) {
    if (boxes) for (let i = 0; i < boxes.length; i++) {
      const { size, at, basis } = boxes[i];
      for (let k = 0; k < 3; k++) {
        const x = m[k], y = m[4 + k], z = m[8 + k];
        core[k] = m[12 + k] + x * at[0] + y * at[1] + z * at[2];
        for (let side = 0; side < 3; side++) arms[side * 3 + k] = (basis ? x * basis[side * 4] + y * basis[side * 4 + 1] + z * basis[side * 4 + 2] : m[side * 4 + k]) * size[side] / 2;
      }
      if (meets()) return true;
    }
    return false;
  }
  /** 고른 것마다 화면에 드는지 다시 보고, 보낼 것이 달라졌으면 참이다. */
  function look(camera) {
    let other = false;
    for (let i = 0; i < picked.length; i++) {
      const slot = picked[i], inside = inFrame(slot.near, slot.placed) || inFrame(slot.old, slot.placed);
      if (inside && !slot.asked) { slot.asked = true; behind.hides(camera, slot); }
      const sent = inside && !slot.hidden;
      if (sent !== slot.sent || sent && slot.anew) other = true;
      slot.sent = sent; slot.anew = false;
    }
    return other;
  }
  function write() {
    own.begin();
    drawn = false;
    for (const slot of picked) {
      if (!slot.sent) continue;
      const { near, old, share, placed, mesh: { userData: { color } } } = slot;
      if (near) { own.put(near, placed, 0, none, color, 0, share < 1 ? 1 + share : 0, slot.model.kind); drawn = true; }
      if (old) { own.put(old, placed, 0, none, color, 0, -1 - share, slot.model.kind); drawn = true; }
    }
  }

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
      if (!changed && !watch.stale(camera, eye) && !behind.stale(camera, seconds)) {
        if (aim(camera) && look(camera)) write();
        return;
      }
      if (watch.take(camera, eye)) for (const slot of laid) slot.now = unseen;
      // 놓거나 치웠으면 다시 적는다. 나머지는 보낸 상자가 달라졌을 때만 적는다.
      let other = dirty;
      dirty = fading = false;
      picked.length = 0;
      behind.start(seconds);
      for (const slot of laid) {
        step(slot, seconds, scale);
        const share = slot.was === slot.now ? 1 : shareOf(slot.since, seconds);
        if (share < 1) fading = true; else slot.was = slot.now;
        // 모형이 물러나는 동안에는 상자가 점묘로 나타나고, 다 나타나면 모형을 거둔다.
        slot.close = slot.now === 0 || slot.was === 0 && slot.model.far !== undefined;
        slot.reveal();
        const near = boxesOf(slot, slot.now), old = share < 1 ? boxesOf(slot, slot.was) : undefined;
        if (near !== slot.near || old !== slot.old || share !== slot.share) { slot.near = near; slot.old = old; slot.share = share; slot.anew = true; }
        if (slot.shelf !== undefined || !near && !old) { if (slot.sent) { slot.sent = false; other = true; } continue; }
        slot.asked = slot.hidden = false;
        picked.push(slot);
      }
      aim(camera);
      if (look(camera) || other) write();
    },
    close() { if (own) boxes.drop(own); },
  };
}
