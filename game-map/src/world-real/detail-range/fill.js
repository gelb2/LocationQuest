// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 묶음 하나에서 거리와 시야에 들고 건물에 가리지 않은 것만 앞자리에 채운다.
import * as THREE from 'three';
import { sendRange } from '../prop-sets.js';
import { lasting } from './crowds.js';
import { build } from './models.js';
import { detailReach as reach } from './names.js';

const posts = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes', 'Car paint']);
const box = new THREE.Box3(), place = new THREE.Matrix4();

/** 묶음의 `i` 번째를 감싸는 지도 좌표의 상자(낮은 쪽 x·y·z, 높은 쪽 x·y·z). 모형을 만들기 전에는 없다. */
function cellOf(crowd, i, east, south) {
  const { mesh, matrices, cells } = crowd;
  if (cells[i] || mesh.userData.make) return cells[i];
  mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
  const { min, max } = box.copy(mesh.geometry.boundingBox).applyMatrix4(place.fromArray(matrices, i * 16));
  return cells[i] = { hull: [min.x + east, min.y, min.z + south, max.x + east, max.y, max.z + south], hidden: false };
}

/** `sight` 는 화면(cell-sight.js의 cellSight), `behind` 는 건물에 가림(coverWatch)이다. */
export function crowdFiller({ queue, sightline, carRadius, sight, behind }) {
  /** 지금 그릴 단계인지와 점묘 값을 정한다. 그리지 않으면 거짓이고, 다 나타난 것은 0이다. */
  let dither = 0;
  function stands(crowd, i) {
    const { inner, outer } = crowd, before = inner ? inner[i].fade : 0, own = outer[i].fade;
    if (before >= 1 || own <= 0) return false;
    dither = before > 0 ? -1 - before : own < 1 ? 1 + own : 0;
    return true;
  }
  /** 위에서 본 지도: 명소의 마지막 단계는 어디에나, 200m보다 멀리 서는 것은 보는 곳 둘레에만 세운다. */
  function standsBelow({ matrices, to }, i, eye) {
    dither = 0;
    return to > lasting || to >= 200 && Math.hypot(matrices[i * 16 + 12] - eye.x, matrices[i * 16 + 14] - eye.z) < reach;
  }

  /** `above` 면 위에서 본 지도이고, `view` 는 화면을 그리는 카메라, `[east, south]` 는 묶음이 선 조각의 자리다. 모형을 기다리면 참을 준다. */
  return function fill(crowd, { eye, above, fighting, view, offset: [east, south] }) {
    const { mesh, matrices, total, picked, dithers, drawn } = crowd, clear = !fighting && sightline.on && posts.has(mesh.name), radius = mesh.name === 'Car paint' ? carRadius : 0;
    let count = 0, same = true, waits = false;
    for (let i = 0; i < total; i++) {
      if (matrices[i * 16 + 15] === 0 || !(above ? standsBelow(crowd, i, eye) : stands(crowd, i))) continue;
      if (clear && sightline.blocks(matrices[i * 16 + 12], matrices[i * 16 + 14], radius)) continue;
      if (mesh.userData.make) {
        // 전투 중에는 한 장에 하나씩 만든다.
        if (fighting) { queue.late(mesh); waits = true; break; }
        build(mesh);
      }
      const cell = cellOf(crowd, i, east, south);
      if (!sight.box(cell.hull) || behind.hides(view, cell)) continue;
      same &&= picked[count] === i && dithers[count] === dither;
      picked[count] = i;
      dithers[count++] = dither;
    }
    mesh.visible = count > 0;
    if (same && count === drawn) return waits;
    crowd.drawn = mesh.count = count;
    if (count) send(crowd, count, east, south);
    return waits;
  };

  /** 고른 것의 자리, 색, 점묘를 앞자리에 적고 그 자리만 보낸다. 경계 구는 적은 것의 상자에서 구한다. */
  function send({ mesh, matrices, colors, coverage, picked, dithers, cells }, count, east, south) {
    const placed = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
    box.makeEmpty();
    for (let slot = 0; slot < count; slot++) {
      const from = picked[slot], { hull } = cells[from];
      for (let k = 0; k < 16; k++) placed[slot * 16 + k] = matrices[from * 16 + k];
      if (colors) for (let k = 0; k < 3; k++) tint[slot * 3 + k] = colors[from * 3 + k];
      coverage.array[slot] = dithers[slot];
      for (let k = 0; k < 3; k++) {
        const low = 'xyz'[k];
        box.min[low] = Math.min(box.min[low], hull[k]);
        box.max[low] = Math.max(box.max[low], hull[k + 3]);
      }
    }
    box.getBoundingSphere(mesh.boundingSphere);
    mesh.boundingSphere.center.x -= east; mesh.boundingSphere.center.z -= south;
    sendRange(mesh.instanceMatrix, count * 16);
    if (colors) sendRange(mesh.instanceColor, count * 3);
    sendRange(coverage, count);
  }
}
