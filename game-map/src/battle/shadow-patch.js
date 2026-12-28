// 정본: [그림자](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 부서진 자리만 지우고 다시 그린다. 사라진 것의 상자를 해의 카메라에 비춘 네모를 모아 두었다가 한 장에 하나씩 내준다.
// 네모가 크거나 많으면 그림자 지도를 한 번에 다시 그린다.
import * as THREE from 'three';
import { shadowMap } from '../shared/draw-rules.js';

/** 네모의 값(shared/draw-rules.js 의 `shadowMap.patch`). 견주는 도구(verification/shadow-patch)가 일부러 틀린 값을 넣는다. */
export const patchRules = { ...shadowMap.patch };

/** 지도를 나눠 그리는 동안 부서진 상자를 이만큼 적어 둔다. 넘치면 지도를 다시 그린다. */
const noted = 24;
/** 다시 그린 네모를 이만큼 적어 둔다. 어느 건물의 그림자가 그사이 지워졌는지 되짚는다. */
const traced = 32;

/** 도형의 상자(`Box3`)를 행렬 `m` 으로 옮겨 월드 축에 나란한 상자를 `out` 에 적는다. `at` 은 행렬이 시작하는 자리다. */
export function worldBox(out, { min, max }, m, at = 0) {
  for (let axis = 0; axis < 3; axis++) {
    const a = m[at + axis], b = m[at + 4 + axis], c = m[at + 8 + axis], middle = (a * (min.x + max.x) + b * (min.y + max.y) + c * (min.z + max.z)) / 2 + m[at + 12 + axis];
    const half = (Math.abs(a) * (max.x - min.x) + Math.abs(b) * (max.y - min.y) + Math.abs(c) * (max.z - min.z)) / 2;
    out[axis] = middle - half; out[axis + 3] = middle + half;
  }
  return out;
}
/** 빈 상자와, 거기에 상자 하나를 더하는 일. */
export function emptyBox(out) { out[0] = out[1] = out[2] = Infinity; out[3] = out[4] = out[5] = -Infinity; return out; }
export function addBox(out, x0, y0, z0, x1, y1, z1) {
  out[0] = Math.min(out[0], x0); out[1] = Math.min(out[1], y0); out[2] = Math.min(out[2], z0);
  out[3] = Math.max(out[3], x1); out[4] = Math.max(out[4], y1); out[5] = Math.max(out[5], z1);
  return out;
}

/** 심은 나무 한 그루가 그림자를 드리우는 자리를 더한다. 나무 칸(world-real/tree-patches.js)과 같은 여유다. */
export function crownBox(out, { x, y, z, spread, height }, [ox, oz]) {
  const side = spread * 1.2;
  return addBox(out, x + ox - side, y - 1, z + oz - side, x + ox + side, y + height * 1.06, z + oz + side);
}

/** `sun` 의 그림자 지도에서 다시 그릴 네모를 모은다. 전투 중에는 새 객체를 만들지 않는다. */
export function shadowPatches(sun) {
  const { shadow } = sun, rects = Array.from({ length: patchRules.most }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0, at: 0, ready: false }));
  const view = new THREE.Matrix4(), notes = new Float64Array(noted * 6), trace = new Int32Array(traced * 4), eye = new THREE.Vector3(), rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let count = 0, whole = false, clock = 0, shaded = -Infinity, wrote = 0, casting = false, turns = 0, wholeAt = 0;

  function drop(i) { const gone = rects[i]; rects[i] = rects[--count]; rects[count] = gone; }
  function put(x0, y0, x1, y1, at, ready) {
    const { near, widest, total, most } = patchRules, all = shadow.mapSize.x * shadow.mapSize.y;
    if ((x1 - x0) * (y1 - y0) > all * widest) { whole = true; return; }
    for (let i = 0; i < count; i++) {
      const r = rects[i], left = Math.min(x0, r.x0), low = Math.min(y0, r.y0), right = Math.max(x1, r.x1), high = Math.max(y1, r.y1);
      if (Math.max(x0, r.x0) - Math.min(x1, r.x1) > near || Math.max(y0, r.y0) - Math.min(y1, r.y1) > near || (right - left) * (high - low) > all * widest) continue;
      x0 = left; y0 = low; x1 = right; y1 = high;
      at = Math.min(at, r.at); ready ||= r.ready;
      drop(i);
      // 넓어진 네모가 앞서 지나친 네모와 이어질 수 있다.
      i = -1;
    }
    if (count === most) { whole = true; return; }
    let area = (x1 - x0) * (y1 - y0);
    for (let i = 0; i < count; i++) area += (rects[i].x1 - rects[i].x0) * (rects[i].y1 - rects[i].y0);
    if (area > all * total) { whole = true; return; }
    const r = rects[count++];
    r.x0 = x0; r.y0 = y0; r.x1 = x1; r.y1 = y1; r.at = at; r.ready = ready;
  }
  /** 월드 상자를 그림자 지도에 비춘 네모를 `rect` 에 적는다. 지도 밖에 있으면 거짓이다. */
  function cast(x0, y0, z0, x1, y1, z1) {
    const { camera, mapSize: { x: wide, y: tall } } = shadow, m = view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2, d = (z1 - z0) / 2;
    const u = ((m[0] * x + m[4] * y + m[8] * z + m[12]) * .5 + .5) * wide, v = ((m[1] * x + m[5] * y + m[9] * z + m[13]) * .5 + .5) * tall;
    const across = (Math.abs(m[0]) * w + Math.abs(m[4]) * h + Math.abs(m[8]) * d) * .5 * wide, along = (Math.abs(m[1]) * w + Math.abs(m[5]) * h + Math.abs(m[9]) * d) * .5 * tall, { room } = patchRules;
    rect.x0 = Math.max(0, Math.floor(u - across) - room); rect.y0 = Math.max(0, Math.floor(v - along) - room); rect.x1 = Math.min(wide, Math.ceil(u + across) + room); rect.y1 = Math.min(tall, Math.ceil(v + along) + room);
    return rect.x0 < rect.x1 && rect.y0 < rect.y1;
  }
  /** 월드 상자의 네모를 넣는다. 지도 밖에 있으면 지울 것이 없다. */
  function lay(x0, y0, z0, x1, y1, z1, ready) { if (cast(x0, y0, z0, x1, y1, z1)) put(rect.x0, rect.y0, rect.x1, rect.y1, clock, ready); }

  return {
    /** 그림자를 드리우던 것이 이 상자에서 사라졌다. 상자를 주지 않으면 지도를 다시 그린다. */
    ask(box) {
      if (!box) { whole = true; return; }
      if (box[0] > box[3]) return;
      if (sun.userData.casting) {
        if (!casting) { casting = true; wrote = 0; }
        if (wrote < noted) for (let i = 0; i < 6; i++) notes[wrote * 6 + i] = box[i];
        wrote++;
      }
      if (!whole) lay(box[0], box[1], box[2], box[3], box[4], box[5], false);
    },
    /** `since` 번째로 그린 뒤에 이 상자의 그림자가 지도에서 지워졌을 수 있는가. 그 뒤에 지도를 통째로 그렸거나 상자에 걸친 네모를 그렸으면 참이다. */
    lost(box, since) {
      if (since < wholeAt || turns - since > traced) return true;
      if (since === turns || !cast(box[0], box[1], box[2], box[3], box[4], box[5])) return false;
      for (let turn = since; turn < turns; turn++) { const k = turn % traced * 4; if (trace[k] < rect.x1 && trace[k + 2] > rect.x0 && trace[k + 1] < rect.y1 && trace[k + 3] > rect.y0) return true; }
      return false;
    },
    /** 전투의 한 걸음마다 부른다. 앞서 내준 지 0.2초가 지났으면 모은 네모를 내준다. 지도를 다시 그려야 하면 참이다. */
    due(now) {
      clock = now;
      let fresh = whole;
      for (let i = 0; i < count; i++) fresh ||= !rects[i].ready;
      if (!fresh || now - shaded <= patchRules.every) return false;
      shaded = now;
      if (whole) return true;
      for (let i = 0; i < count; i++) rects[i].ready = true;
      return false;
    },
    /** 이번 장에 다시 그릴 네모. 가장 오래 기다린 것이고, 함께 기다린 것 가운데서는 카메라에 가까운 것이다. 돌려준 값은 다음에 부를 때까지만 쓴다. */
    take(camera) {
      if (whole || !count) return undefined;
      const { x: wide, y: tall } = shadow.mapSize, { camera: { projectionMatrix, matrixWorldInverse } } = shadow;
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrixWorldInverse).applyMatrix4(projectionMatrix);
      const x = (eye.x * .5 + .5) * wide, y = (eye.y * .5 + .5) * tall;
      let first = -1, away = 0;
      for (let i = 0; i < count; i++) {
        const r = rects[i], far = Math.hypot((r.x0 + r.x1) / 2 - x, (r.y0 + r.y1) / 2 - y);
        if (r.ready && (first < 0 || r.at < rects[first].at || r.at === rects[first].at && far < away)) { first = i; away = far; }
      }
      if (first < 0) return undefined;
      drop(first);
      const r = rects[count], k = turns++ % traced * 4;
      trace[k] = r.x0; trace[k + 1] = r.y0; trace[k + 2] = r.x1; trace[k + 3] = r.y1;
      return r;
    },
    /** 지도를 다시 그렸다. 기다리던 네모도 모두 담겼다. */
    flush() { wholeAt = ++turns; count = wrote = 0; whole = casting = false; },
    /** 나눠 그리던 지도로 갈아 끼웠다. 먼저 그린 조각에는 그사이 부서진 것이 남아 있어, 적어 둔 상자를 새 지도에 다시 비춘다. */
    recast() {
      const some = casting ? wrote : 0;
      wholeAt = ++turns;
      count = wrote = 0; whole = some > noted; casting = false;
      for (let i = 0; i < some && !whole; i++) { const k = i * 6; lay(notes[k], notes[k + 1], notes[k + 2], notes[k + 3], notes[k + 4], notes[k + 5], true); }
    },
    get waiting() { return count; },
    /** 지도나 네모를 다시 그린 횟수. */
    get turns() { return turns; },
  };
}

/** 해의 그림자 패스를 네모 하나로 좁힌다. 투영 행렬과 뷰포트는 그대로 두고 가위(scissor)만 켜서, 네모 안의 텍셀은 지도를 통째로 그렸을 때와 같은 값을 얻는다.
 * three.js 의 그림자 패스를 그대로 쓰므로 깊이 재질, `shadowSide`, `onBeforeShadow` 도 같다. */
export function patchLamp(sun, target) {
  const { shadow } = sun, frustum = new THREE.Frustum(), camera = new THREE.OrthographicCamera(), view = new THREE.Matrix4();
  /** 칸을 고를 때 쓰는 네모의 네 변 [-왼쪽, 오른쪽, -아래, 위]. NDC 다. part-spans.js 가 읽는다. */
  const edges = new Float64Array(4);
  camera.matrixAutoUpdate = camera.matrixWorldAutoUpdate = false;
  const own = Object.create(shadow, {
    map: { value: target, writable: true }, needsUpdate: { value: false, writable: true },
    updateMatrices: { value() {} }, getFrustum: { value: () => frustum },
  });
  return {
    light: { shadow: own }, frustum,
    /** 네모만 담는 카메라. 물체를 거를 때만 쓴다. */
    camera,
    /** 네모로 좁힌다. */
    narrow({ x0, y0, x1, y1 }) {
      const { left, right, top, bottom, near, far, matrixWorld, matrixWorldInverse } = shadow.camera, { x: wide, y: tall } = shadow.mapSize, { spare } = patchRules;
      edges[0] = 1 - (x0 - spare) / wide * 2; edges[1] = (x1 + spare) / wide * 2 - 1; edges[2] = 1 - (y0 - spare) / tall * 2; edges[3] = (y1 + spare) / tall * 2 - 1;
      camera.left = left + (right - left) * (x0 - spare) / wide; camera.right = left + (right - left) * (x1 + spare) / wide;
      camera.bottom = bottom + (top - bottom) * (y0 - spare) / tall; camera.top = bottom + (top - bottom) * (y1 + spare) / tall;
      camera.near = near; camera.far = far;
      camera.updateProjectionMatrix();
      camera.matrixWorld.copy(matrixWorld);
      camera.matrixWorldInverse.copy(matrixWorldInverse);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, matrixWorldInverse));
      target.scissor.set(x0, y0, x1 - x0, y1 - y0);
      target.scissorTest = true;
      shadow.camera.userData.patch = edges;
    },
    /** 지도 전체로 되돌린다. */
    widen() { target.scissorTest = false; shadow.camera.userData.patch = undefined; },
  };
}
