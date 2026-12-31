// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 날아가는 파편, 탄, 탄피, 멈춘 잔해, 접촉 그림자처럼 자리를 줄로 적는 묶음을 그리기 직전에 고른다. 자리도 시야도 가리개도 그대로면 앞 장의 답을 쓴다.
// 보이는 줄을 앞으로 모아 그만큼만 그린다. 나머지 줄도 뒤에 남겨 두므로, 그림자는 그 가운데 해의 눈에 드는 줄을 따로 고른다(batch.js 의 `rubbleShade`).
import * as T from 'three';
import { view } from '../render/effect-view.js';

import { sendRows, swapRows, trackRows, writeRow } from './row-uploads.js';

// 그림자 비용 스위치는 그리기 직전까지 전체 줄을 원래 순서로 읽는다.
export const shadowRows = { inspect: false };
const ball = new T.Sphere();

/** `end` m 밖, 화면 밖, 건물 뒤의 줄을 본 화면에 보내지 않는다. `speed` 는 가장 빠른 줄의 m/초다. 그림자와 다른 카메라는 모두 그린다. `whole` 이면 줄의 차례가 그림을 바꾸는 묶음이라 통째로 고른다. */
export function movingRows(mesh, end, speed, whole = false) {
  const { instanceMatrix: places, instanceColor: tint, onBeforeRender: before } = mesh;
  const radii = new Float32Array(places.count), sphere = mesh.boundingSphere = new T.Sphere();
  const box = new Float64Array(6);
  let total = 0, seen = 0, picked = -1;
  trackRows(places, !whole);
  if (tint) trackRows(tint, !whole);
  mesh.radii = radii;
  const trade = (a, b) => {
    swapRows(places, a, b);
    const radius = radii[a]; radii[a] = radii[b]; radii[b] = radius;
    if (tint) swapRows(tint, a, b);
  };
  function choose(from) {
    const { array } = places;
    seen = 0;
    for (let i = 0; i < total; i++) {
      const x = array[i * 16 + 12], y = array[i * 16 + 13], z = array[i * 16 + 14], r = radii[i];
      // 네모는 비스듬한 면에서 공보다 넓다. 공이 화면 밖이면 네모가 걸쳐도 보내지 않는다.
      ball.center.set(x, y, z); ball.radius = r;
      if (!from.intersectsSphere(ball) || !view.sees(x - r, y - r, z - r, x + r, y + r, z + r, end, speed)) continue;
      if (i !== seen) trade(i, seen);
      seen++;
    }
    if (mesh.stand) seen = mesh.stand.split(mesh, seen, radii, trade);
  }
  mesh.intersectsFrustum = from => {
    if (!view.rehearsing) {
      if (!total || !view.drawn(from, box[0], box[1], box[2], box[3], box[4], box[5], end, speed)) return false;
      if (!whole && view.holds(from)) {
        if (picked !== view.sight) { choose(from); picked = view.sight; }
        if (!seen) return false;
      }
    }
    // Three.js는 시야를 검사한 직후 버퍼를 읽는다. 그 그림에서 읽을 차례로 바꾼 뒤 전송한다.
    sendRows(places);
    if (tint) sendRows(tint);
    return true;
  };
  // 그림자는 본 화면의 줄을 고른 뒤, 본 화면을 그리기 전에 그린다. 그래서 줄의 수는 저마다 그리기 직전에 정한다.
  mesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    if (!view.rehearsing) mesh.count = camera === view.camera && picked === view.sight ? seen : total;
    before.call(this, renderer, scene, camera, geometry, material, group);
  };
  /** 줄 `count` 개를 다 적은 뒤 부른다. 감싸는 네모와 공을 다시 잰다. */
  return function sent(count) {
    total = mesh.total = mesh.count = count;
    picked = -1;
    mesh.stand?.rewritten(mesh);
    if (!count) return;
    const { array } = places, { geometry, shade } = mesh, inner = geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere), reach = inner.center.length() + inner.radius;
    box[0] = box[1] = box[2] = Infinity; box[3] = box[4] = box[5] = -Infinity;
    for (let i = 0; i < count; i++) {
      const at = i * 16;
      let most = 0;
      for (let axis = at; axis < at + 12; axis += 4) most = Math.max(most, array[axis] ** 2 + array[axis + 1] ** 2 + array[axis + 2] ** 2);
      const r = radii[i] = reach * Math.sqrt(most);
      for (let k = 0; k < 3; k++) { const middle = array[at + 12 + k]; if (middle - r < box[k]) box[k] = middle - r; if (middle + r > box[k + 3]) box[k + 3] = middle + r; }
    }
    sphere.center.set((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2);
    sphere.radius = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2;
    if (!shade) return;
    shade.inspectRows = undefined;
    if (shadowRows.inspect) {
      const staging = shade.staging ??= new Float32Array(array.length);
      for (let i = 0; i < count * 16; i++) staging[i] = array[i];
      shade.inspectRows = staging;
    }
    // 실제 그림자 버퍼는 해의 카메라에서 채운다. 준비 그림만 고르기 전에 그린다.
    if (view.rehearsing) {
      for (let i = 0; i < count; i++) writeRow(shade.instanceMatrix, i, array, i * 16);
      sendRows(shade.instanceMatrix);
    }
    shade.count = count;
  };
}
