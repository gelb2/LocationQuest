// 정본: [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 작은 부품을 눈 둘레에만 그린다. 합친 메시는 칸(squares)으로, 여럿 세운 모형은 묶음(crowds)으로 받아 거리가 바뀔 때 다시 채운다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { hold } from '../shared/draw-rules.js';
import { cellSight, coverWatch, sightWatch } from './cell-sight.js';
import { standingCrowds } from './detail-range/crowds.js';
import { crowdFiller } from './detail-range/fill.js';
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
  const squares = [], crowds = standingCrowds(), queue = modelQueue(), sightline = clearSightline();
  const watch = sightWatch(), sight = cellSight(), eye = new THREE.Vector3(), corner = new THREE.Vector3(), offset = [0, 0];
  const behind = coverWatch((view, { hull }) => coveredByBuildings(view, hull[0], hull[1], hull[2], hull[3], hull[4], hull[5]));
  const fill = crowdFiller({ queue, sightline, carRadius, sight, behind });
  let wasAbove, wasBattle, fading = false, changed = true, waiting = false;
  /** 다음 갱신에서 묶음을 다시 채운다. */
  const moved = () => { changed = true; };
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
    for (const { mesh, drawn } of crowds.list) mesh.visible = drawn > 0 && (enlarged || !tiny.has(mesh.name));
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
      queue.replace(from ? crowds.list.filter(({ mesh, matrices, total, to: end }) => mesh.userData.make
        && Array.from({ length: total }, (_, i) => Math.hypot(matrices[i * 16 + 12] - from.x, matrices[i * 16 + 14] - from.z)).some(away => away < Math.min(end, reach))) : []);
    },
    /** 이 카메라로 볼 것을 고른다. `camera` 의 자리는 이 조각의 좌표이고 `camera.view` 가 화면을 그리는 카메라다(tile-world.js). 거리는 카메라에서, 위에서 본 지도(직교 카메라)에서는 보는 곳 `target` 에서 잰다. */
    update(camera, target, tank, time) {
      const fighting = Boolean(tank), above = !camera.isPerspectiveCamera, view = camera.view ?? camera;
      if (queue.next()) moved();
      eye.copy(above ? target : camera.position);
      const switched = above !== wasAbove || fighting !== wasBattle, still = !changed && !switched && !fading && !waiting && !watch.stale(view, eye);
      if (still && !behind.stale(view, time ?? 0)) { if (above) showDetails(camera.zoom > 2.2); return; }
      // 자리를 옮기거나 전투를 여닫으면 점묘 없이 바로 정한다.
      if (watch.take(view, eye) || switched) crowds.restart();
      wasAbove = above; wasBattle = fighting; changed = false;
      world.updateWorldMatrix(true, false);
      corner.setFromMatrixPosition(world.matrixWorld);
      offset[0] = corner.x; offset[1] = corner.z;
      fading = !above && crowds.fade(eye, time);
      sight.aim(view);
      behind.start(time ?? 0);
      waiting = false;
      for (const crowd of crowds.list) if (fill(crowd, { eye, above, fighting, view, offset })) waiting = true;
      if (above) showDetails(camera.zoom > 2.2);
      else for (const part of squares) part.visible = part.geometry.boundingBox.distanceToPoint(eye) < reach * (part.visible ? 1 + hold : 1 - hold);
    },
  };
}
