// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 작은 부품을 눈 둘레에만 그린다. 합친 메시는 칸(squares)으로, 여럿 세운 모형은 묶음(crowds)으로 받아 거리가 바뀔 때 다시 채운다.
import * as THREE from 'three';
import { standingCrowds } from './detail-range/crowds.js';
import { crowdFiller } from './detail-range/fill.js';
import { crowdSight } from './detail-range/in-sight.js';
import { modelQueue } from './detail-range/models.js';
import { detailLayer, detailNames, detailReach as reach } from './detail-range/names.js';
import { clearSightline } from './detail-range/sightline.js';
import { squareSteps } from './detail-range/squares.js';
import { crowdWarming } from './detail-range/warm.js';
import { drain } from './steps.js';

export { detailHeight, detailLayer, detailNames, detailReach, highAbove, skywardLayer } from './detail-range/names.js';
export { cutIntoSquares, squareSteps } from './detail-range/squares.js';

const tiny = new Set(['Sleepers', 'Utility poles', 'Street boxes', 'Shelter glass', 'Signal light']);

/** Shows small parts only around a close camera. The whole-map view keeps them once it is zoomed in. */
/** 전투를 켠 지도는 `kept` 로 한 자리에 선 것(가로등·전신주·신호등·세운 차)의 모형을 받아 둔다: 쓰러뜨릴 때 같은 모형을 쓴다. */
export function makeDetailRange(world, { carRadius = 0, kept, packed } = {}) {
  const step = 14, squares = [], activeSquares = new WeakSet(), crowds = standingCrowds(Boolean(kept)), queue = modelQueue(), sightline = clearSightline();
  const anchor = new THREE.Vector3(Infinity, 0, 0), eye = new THREE.Vector3();
  let wasClose, wasBattle, fading = false;
  /** 다음 갱신에서 묶음을 다시 채운다. */
  const moved = () => { anchor.set(Infinity, 0, 0); };
  const fill = crowdFiller({ queue, sightline, carRadius }), inSight = crowdSight(crowds.list);
  /** Takes in the small parts under `root`, a step at a time. Parts built after the first frame join the same way. */
  function* addSteps(root) {
    const found = [], joined = [];
    root.traverse(mesh => {
      // Bongeunsa's deferred models share their material with full-size civic meshes.
      if (mesh.isMesh && (detailNames.has(mesh.name) || (mesh.isInstancedMesh && mesh.name === 'Seoul civic buildings'))) found.push(mesh);
    });
    for (const mesh of found) {
      kept?.(mesh);
      if (mesh.isInstancedMesh) { crowds.join(mesh); joined.push(mesh); continue; }
      const parts = yield* squareSteps(mesh, packed);
      mesh.parent.add(...parts);
      mesh.removeFromParent();
      squares.push(...parts.flatMap(part => part.squares ?? part));
      joined.push(...parts);
    }
    // The river mirror draws layer 0 only.
    for (const { layers } of joined) layers.set(detailLayer);
    moved();
  }
  const add = root => drain(addSteps(root));
  add(world);

  /** From above, poles and boxes are smaller than a pixel until the map is enlarged. */
  function showDetails(enlarged) {
    for (const part of squares) part.visible = enlarged;
    for (const { mesh } of crowds.list) mesh.visible = !mesh.userData.make && (enlarged || !tiny.has(mesh.name));
  }
  return {
    add,
    addSteps,
    ...crowdWarming(crowds.list, moved),
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다(전투). 모은 자리는 다시 채울 때 나오지 않는다. */
    take: (test, around = [0, 0, Infinity], buffer) => crowds.take(test, around, buffer, moved),
    keepClear(from, to) {
      sightline.between(from, to);
      moved();
      // What stands around the eye is built one by one while it is still on its way.
      queue.replace(from ? crowds.list.filter(({ mesh, matrices, total }) => mesh.userData.make
        && Array.from({ length: total }, (_, i) => Math.hypot(matrices[i * 16 + 12] - from.x, matrices[i * 16 + 14] - from.z)).some(away => away < Math.min(mesh.userData.range?.[1] ?? reach, reach))) : []);
    },
    update(camera, target, tank, time, steady = camera) {
      const fighting = Boolean(tank);
      if (queue.next()) moved();
      const close = camera.isPerspectiveCamera;
      eye.copy(tank ?? (close ? camera.position : target));
      if (close === wasClose && fighting === wasBattle && !fading && eye.distanceTo(anchor) < (fighting ? 4 : step)) {
        if (!close) showDetails(camera.zoom > 2.2);
        else if (fighting) inSight(steady, time);
        return;
      }
      // 자리나 모형이 바뀌었거나 전투가 막 켜졌으면 모두 채운다.
      const every = !fighting || wasBattle !== fighting || wasClose !== close || anchor.x === Infinity;
      if (wasBattle !== fighting) crowds.restart();
      wasBattle = fighting;
      wasClose = close;
      fading = fighting && crowds.fade(eye, time);
      anchor.copy(eye);
      // 전투에서 가까운 모형은 옅기만 보고 고른다. 옅기가 그대로인 묶음은 채운 것이 같으므로 다시 채우고 올리지 않는다. 먼 모형은 거리의 끝도 보므로 늘 채운다.
      for (const crowd of crowds.list) if (every || crowd.stale || !crowd.near) { crowd.stale = false; fill(crowd, eye, !close, fighting); }
      if (!close) showDetails(camera.zoom > 2.2);
      else {
        for (const part of squares) {
          const where = part.geometry.boundingBox.distanceToPoint(eye);
          part.visible = fighting ? where < reach * (activeSquares.has(part) ? 1.075 : .925) : where < reach;
          if (fighting) { if (part.visible) activeSquares.add(part); else activeSquares.delete(part); }
        }
        // 하나도 그리지 않는 빈 묶음을 켜 두면 쓰지 않을 셰이더를 엮는다.
        for (const { mesh, drawn } of crowds.list) mesh.visible = drawn > 0;
        if (fighting) inSight(steady, time);
      }
    },
  };
}
