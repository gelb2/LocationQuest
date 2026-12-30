// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 날아가는 파편, 탄, 탄피, 멈춘 잔해, 접촉 그림자처럼 자리를 줄로 적는 묶음을 그리기 직전에 고른다. 자리도 시야도 가리개도 그대로면 앞 장의 답을 쓴다.
// 보이는 줄을 앞으로 모아 그만큼만 그린다. 나머지 줄도 뒤에 남겨 두므로, 그림자는 그 가운데 해의 눈에 드는 줄을 따로 고른다(batch.js 의 `rubbleShade`).
import * as T from 'three';
import { view } from '../render/effect-view.js';

/** 다시 올릴 구간을 적는다. 구간은 속성마다 한 개를 돌려 쓴다. */
function upload(attribute, count, range) {
  range.count = count * attribute.itemSize;
  attribute.updateRanges.length = 0;
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
}
const ball = new T.Sphere();
function swap(array, width, a, b) {
  for (let k = 0; k < width; k++) { const old = array[a * width + k]; array[a * width + k] = array[b * width + k]; array[b * width + k] = old; }
}

/** `end` m 밖, 화면 밖, 건물 뒤의 줄을 본 화면에 보내지 않는다. `speed` 는 가장 빠른 줄의 m/초다. 그림자와 다른 카메라는 모두 그린다. `whole` 이면 줄의 차례가 그림을 바꾸는 묶음이라 통째로 고른다. */
export function movingRows(mesh, end, speed, whole = false) {
  const { instanceMatrix: places, onBeforeRender: before } = mesh, radii = new Float32Array(places.count), sphere = mesh.boundingSphere = new T.Sphere(), range = { start: 0, count: 0 }, hues = { start: 0, count: 0 };
  const box = new Float64Array(6);
  let total = 0, seen = 0, picked = -1, moved = false;
  mesh.radii = radii;
  const trade = (a, b) => { swap(places.array, 16, a, b); swap(radii, 1, a, b); if (mesh.instanceColor) swap(mesh.instanceColor.array, 3, a, b); moved = true; };
  function choose(from) {
    const { array } = places;
    moved = false; seen = 0;
    for (let i = 0; i < total; i++) {
      const x = array[i * 16 + 12], y = array[i * 16 + 13], z = array[i * 16 + 14], r = radii[i];
      // 네모는 비스듬한 면에서 공보다 넓다. 공이 화면 밖이면 네모가 걸쳐도 보내지 않는다.
      ball.center.set(x, y, z); ball.radius = r;
      if (!from.intersectsSphere(ball) || !view.drawn(from, x - r, y - r, z - r, x + r, y + r, z + r, end, speed)) continue;
      if (i !== seen) trade(i, seen);
      seen++;
    }
    if (mesh.stand) seen = mesh.stand.split(mesh, seen, radii, trade);
    if (!moved) return;
    upload(places, total, range);
    if (mesh.instanceColor) upload(mesh.instanceColor, total, hues);
  }
  mesh.intersectsFrustum = from => {
    if (view.rehearsing) return true;
    if (!total || !view.drawn(from, box[0], box[1], box[2], box[3], box[4], box[5], end, speed)) return false;
    if (whole || !view.holds(from)) return true;
    if (picked !== view.sight) { choose(from); picked = view.sight; }
    return seen > 0;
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
    // 그림자의 줄은 그리기 직전에 고른다. 그 전에 움직임을 견주는 쪽(cheat/gate/shadow-dirty.js)은 모든 줄을 읽는다.
    const { array: cast } = shade.instanceMatrix;
    for (let i = 0; i < count * 16; i++) cast[i] = array[i];
    shade.count = count;
  };
}
